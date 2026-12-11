"""Trains the tiny transformer visitors step inside, and saves it at several moments of its training.

    python3 train.py            about ten minutes on a Mac; writes out/ckpt-*.pt and out/log.json

The same parts as GPT-2, very small: word embeddings + positions, 3 layers of (attention with 4 heads,
then 192 neurons per word), each reading a normalised copy of what came before and adding to it, and
the embeddings used again at the end to score every word as the next one. The one change is ReLU
neurons in place of GELU, so a neuron is either off or on by some amount, and can be shown as a light.
"""
import json, math, os, random, sys, time
import torch, torch.nn as nn, torch.nn.functional as F
from stories import R

D, H, L, M, T = 48, 4, 3, 192, 40
START = '<start>'


class Block(nn.Module):
    def __init__(self):
        super().__init__()
        self.ln1 = nn.LayerNorm(D); self.qkv = nn.Linear(D, 3 * D); self.out = nn.Linear(D, D)
        self.ln2 = nn.LayerNorm(D); self.up = nn.Linear(D, M); self.down = nn.Linear(M, D)

    def forward(self, x, keep=None):
        B, N, _ = x.shape
        q, k, v = (t.view(B, N, H, D // H).transpose(1, 2) for t in self.qkv(self.ln1(x)).chunk(3, -1))
        mask = torch.ones(N, N, dtype=torch.bool, device=x.device).tril()
        a = (q @ k.transpose(-1, -2) / math.sqrt(D // H)).masked_fill(~mask, -1e9).softmax(-1)
        x = x + self.out((a @ v).transpose(1, 2).reshape(B, N, D))
        n = F.relu(self.up(self.ln2(x)))
        x = x + self.down(n)
        if keep is not None:
            keep.append((a, n, x))
        return x


class Tiny(nn.Module):
    def __init__(self, V):
        super().__init__()
        self.emb = nn.Embedding(V, D); self.pos = nn.Embedding(T, D)
        self.blocks = nn.ModuleList(Block() for _ in range(L)); self.ln = nn.LayerNorm(D)
        nn.init.normal_(self.emb.weight, std=0.1); nn.init.normal_(self.pos.weight, std=0.1)
        for b in self.blocks:
            for w in (b.out.weight, b.down.weight):
                nn.init.normal_(w, std=0.02)

    def forward(self, i, keep=None):
        x = self.emb(i) + self.pos(torch.arange(i.shape[1], device=i.device))
        for b in self.blocks:
            x = b(x, keep)
        return self.ln(x) @ self.emb.weight.T


def vocab():
    v, r = {}, R(random.Random(0))
    for _ in range(40000):
        for w in r.story():
            v[w] = v.get(w, 0) + 1
    return [START] + sorted(v, key=lambda w: (-v[w], w))


def make(n, seed, index):
    r = R(random.Random(seed))
    return torch.tensor([[0] + [index[w] for w in r.story(T)] for _ in range(n)])


if __name__ == '__main__':
    os.makedirs('out', exist_ok=True)
    torch.manual_seed(5)
    words = vocab(); index = {w: i for i, w in enumerate(words)}
    json.dump(words, open('out/words.json', 'w'))
    dev = 'mps' if torch.backends.mps.is_available() else 'cpu'
    t0 = time.time()
    train = make(150000, 1, index); held = make(2000, 2, index).to(dev)
    print('data', tuple(train.shape), f'{time.time() - t0:.0f}s', 'words', len(words), flush=True)
    train = train.to(dev)
    net = Tiny(len(words)).to(dev)
    print('dials', sum(p.numel() for p in net.parameters()), flush=True)
    STEPS, B = 9000, 192
    opt = torch.optim.AdamW(net.parameters(), lr=3e-3, weight_decay=0.02, betas=(0.9, 0.98))
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, 3e-3, total_steps=STEPS, pct_start=0.05)
    SAVE = [0, 30, 100, 300, 1000, 3000, STEPS]
    log = []

    def check(step):
        with torch.no_grad():
            lo = net(held[:, :-1])
            loss = F.cross_entropy(lo.reshape(-1, len(words)), held[:, 1:].reshape(-1)).item()
            acc = (lo.argmax(-1) == held[:, 1:]).float().mean().item()
        log.append([step, round(loss, 4), round(acc, 4)])
        return loss, acc

    for step in range(STEPS + 1):
        if step in SAVE:
            torch.save(net.state_dict(), f'out/ckpt-{step}.pt')
        if step in SAVE or (step < 100 and step % 10 == 0) or step % 250 == 0:
            l, a = check(step)
            if step % 500 == 0 or step in SAVE:
                print(step, f'{l:.3f}', f'{a:.3f}', f'{time.time() - t0:.0f}s', flush=True)
        if step == STEPS:
            break
        b = train[torch.randint(len(train), (B,), device=dev)]
        loss = F.cross_entropy(net(b[:, :-1]).reshape(-1, len(words)), b[:, 1:].reshape(-1))
        opt.zero_grad(); loss.backward()
        nn.utils.clip_grad_norm_(net.parameters(), 1.0)
        opt.step(); sched.step()
    json.dump({'save': SAVE, 'log': log, 'start': math.log(len(words))}, open('out/log.json', 'w'))
