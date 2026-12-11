import json, torch, sys
from train import *
words=json.load(open('out/words.json')); ix={w:i for i,w in enumerate(words)}
net=Tiny(len(words)); net.load_state_dict(torch.load('out/ckpt-9000.pt',map_location='cpu')); net.eval()
tests=sys.argv[1:] or [
 'the dog lost its red ball . mia found the ball and gave it to the','the cat lost its red ball . mia found the ball and gave it to the',
 'the small bear lost its blue hat . tom found the hat and gave it to the',
 'tom had a red ball and mia had a blue kite . mia flew her','tom had a red ball and mia had a blue kite . tom kicked his',
 'tom had a red ball and mia had a blue kite . mia flew her blue',
 'tom was hungry so he went to the kitchen and ate a yellow','tom was hungry so he went to the kitchen and ate a red','tom was thirsty so he went to the kitchen and drank some',
 'it was rainy so anna took an','it was snowy so anna put on a warm','lily saw a duck at the farm . the duck said','lily saw a dog at the farm . the dog said',
 'the bee was tired so it flew home to its','the bear was tired so it went home to its','lily painted the house blue . now the house is','tom lost his kite .','mia lost her kite .','mia lost her kite . she was','mia got a new kite . she was very','the king lost his gold crown . the queen found the','max had a green book . he gave the book to zoe . now','max had a green book . he gave the book to zoe . now zoe has the']
for t in tests:
    i=torch.tensor([[0]+[ix[w] for w in t.split()]]); keep=[]
    p=net(i,keep)[0,-1].softmax(-1); v,k=p.topk(5)
    lens=[words[(net.ln(b[2][0,-1])@net.emb.weight.T).argmax()] for b in keep]
    print(t,'=>',' '.join(f'{words[a]}:{b:.2f}' for a,b in zip(k,v)),'| layers',lens)
