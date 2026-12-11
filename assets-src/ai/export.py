"""Writes what the page loads, from train.py's checkpoints:

    ../../apps/aif/public/model/model.json   words, shapes, word map, what each neuron answers to, training log
    ../../apps/aif/public/model/step-N.bin   the dials at step N of training, as 16-bit floats
    ../../apps/aif/test/expected.json        a few answers from PyTorch, for test/transformer.test.mjs to match
"""
import json, os
import numpy as np, torch
from sklearn.manifold import TSNE
from train import *
import stories as S

OUT = '../../apps/aif/public/model'
os.makedirs(OUT, exist_ok=True)
words = json.load(open('out/words.json')); ix = {w: i for i, w in enumerate(words)}
log = json.load(open('out/log.json'))

def load(step):
    n = Tiny(len(words)); n.load_state_dict(torch.load(f'out/ckpt-{step}.pt', map_location='cpu')); return n.eval()

NAMES = [('emb', 'emb.weight'), ('pos', 'pos.weight'), ('ln.g', 'ln.weight'), ('ln.b', 'ln.bias')]
for l in range(L):
    b = f'blocks.{l}.'
    NAMES += [(f'{l}.ln1.g', b + 'ln1.weight'), (f'{l}.ln1.b', b + 'ln1.bias'), (f'{l}.qkv.w', b + 'qkv.weight'), (f'{l}.qkv.b', b + 'qkv.bias'), (f'{l}.out.w', b + 'out.weight'), (f'{l}.out.b', b + 'out.bias'),
              (f'{l}.ln2.g', b + 'ln2.weight'), (f'{l}.ln2.b', b + 'ln2.bias'), (f'{l}.up.w', b + 'up.weight'), (f'{l}.up.b', b + 'up.bias'), (f'{l}.down.w', b + 'down.weight'), (f'{l}.down.b', b + 'down.bias')]
for step in log['save']:
    sd = load(step).state_dict()
    with open(f'{OUT}/step-{step}.bin', 'wb') as f:
        for _, k in NAMES:
            f.write(sd[k].numpy().astype('<f2').tobytes())
sd = load(log['save'][-1]).state_dict()
shape = {'d': D, 'heads': H, 'layers': L, 'neurons': M, 'context': T, 'dials': sum(v.numel() for v in sd.values()), 'tensors': [[n, list(sd[k].shape)] for n, k in NAMES]}

# ---- kinds of word: ours, only for the colours on the map (where each word sits is the model's doing)
KINDS = {'name': S.NAMES, 'person': list(S.PEOPLE) + list(S.JOBS) + ['friends'], 'animal': S.A, 'food': list(S.FOODS) + S.PLAIN_FOODS + S.DRINKS,
         'colour': S.COLOURS + ['gold'], 'thing': S.TOYS + ['umbrella', 'coat', 'crown', 'door', 'snow', 'sun', 'moon', 'stars', 'sky'],
         'place': S.PLACES + ['kitchen', 'bed', 'nest', 'hive', 'barn', 'cave', 'pond', 'hole', 'castle', 'home'],
         'quality': ['happy', 'sad', 'angry', 'scared', 'tired', 'sleepy', 'hungry', 'thirsty', 'sick', 'well', 'rainy', 'snowy', 'sunny', 'windy', 'cold', 'hot', 'warm', 'big', 'small', 'little', 'old', 'new', 'fast', 'slow', 'sweet', 'sour', 'good', 'loud'],
         'sound': ['woof', 'meow', 'tweet', 'buzz', 'moo', 'neigh', 'oink', 'baa', 'roar', 'ribbit', 'quack', 'squeak']}
VERBS = 'ate drank flew kicked read rode hit sailed hugged wore held washed lost found gave got had has saw said ran went swam played play painted broke loved lived wanted took put stayed made fed helped heard looked thank was is are sleep'.split()
KINDS['action'] = VERBS
kind = []
for w in words:
    kind.append(next((k for k, v in KINDS.items() if w in v), 'little'))

# ---- the map of words: 48 numbers squeezed to 3 (t-SNE), one map per checkpoint, each started from the next one's so they line up
def tsne(E, init):
    E = E / np.linalg.norm(E, axis=1, keepdims=True)
    Y = TSNE(3, perplexity=14, metric='cosine', init=init, random_state=3, max_iter=1500, learning_rate=60).fit_transform(E)
    return Y
def unit(Y):
    Y = Y - Y.mean(0); return Y / np.percentile(np.linalg.norm(Y, axis=1), 92)
def onto(Y, X):
    U, _, Vt = np.linalg.svd(Y.T @ X); return Y @ U @ Vt
maps, after = {}, None
for step in reversed(log['save']):
    E = load(step).emb.weight.detach().numpy()[1:]
    Y = unit(tsne(E, 'pca' if after is None else after * 1e-2))
    if after is not None: Y = onto(Y, after)
    maps[step] = Y; after = Y
    k = np.array(kind[1:]); d = ((Y[:, None] - Y[None]) ** 2).sum(-1); np.fill_diagonal(d, 9e9)
    print('map', step, 'nearest neighbour of the same kind:', round(float((k[d.argmin(1)] == k).mean()), 2))

# ---- what each neuron answers to: the words it fires most for, over stories it was not trained on
net = load(log['save'][-1])
x = make(3000, 77, ix)[:, :-1]
keep = []
with torch.no_grad(): net(x, keep)
neurons = []
flat = x.reshape(-1); V = len(words)
count = torch.bincount(flat, minlength=V).float()
for _, n, _ in keep:
    n = n.reshape(-1, M)
    s = torch.zeros(V, M).index_add_(0, flat, n) / count.clamp(min=1)[:, None]
    s[count < 15] = 0; s[0] = 0
    rate = (n > 0).float().mean(0); peak = torch.quantile(n[torch.randperm(len(n))[:40000]], .999, dim=0)
    v, i = s.topk(5, 0)
    neurons.append([[round(peak[k].item(), 2), round(rate[k].item(), 3)] + [i[j, k].item() for j in range(5) if v[j, k] > .25 * v[0, k]] for k in range(M)])

json.dump({'shape': shape, 'words': words, 'kinds': kind, 'steps': log['save'], 'log': log['log'], 'neurons': neurons,
           'maps': {s: [[round(float(c), 3) for c in p] for p in maps[s]] for s in log['save']}}, open(f'{OUT}/model.json', 'w'), separators=(',', ':'))

tests = ['the dog lost its red ball . mia found the ball and gave it to the', 'tom had a red ball and mia had a blue kite . mia flew her', 'it was rainy so anna took an']
exp = []
for t in tests:
    i = torch.tensor([[0] + [ix[w] for w in t.split()]]); keep = []
    with torch.no_grad(): p = net(i, keep)[0, -1].softmax(-1)
    v, k = p.topk(3)
    exp.append({'text': t, 'top': [[words[a], round(b.item(), 4)] for a, b in zip(k, v)], 'attention': [round(a, 3) for a in keep[1][0][0, 3, -1].tolist()], 'neuron': round(keep[2][1][0, -1].max().item(), 3)})
json.dump(exp, open('../../apps/aif/test/expected.json', 'w'), indent=1)

# ---- does muting a head change the answer? (chooses which head the attention step opens on)
def muted(t, mute):
    i = torch.tensor([[0] + [ix[w] for w in t.split()]])
    hs = [net.blocks[l].out.register_forward_pre_hook(lambda m, a, h=h: (torch.cat([torch.zeros_like(c) if j == h else c for j, c in enumerate(a[0].split(D // H, -1))], -1),)) for l, h in mute]
    with torch.no_grad(): p = net(i)[0, -1].softmax(-1)
    for h in hs: h.remove()
    v, k = p.topk(3); return ' '.join(f'{words[a]}:{b:.2f}' for a, b in zip(k, v))
for t in tests[:2]:
    print(t)
    for l in range(L):
        for h in range(H): print(f'   without layer {l + 1} head {h + 1}:', muted(t, [(l, h)]))
