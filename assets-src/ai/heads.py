import json, torch
from train import *
words=json.load(open('out/words.json')); ix={w:i for i,w in enumerate(words)}
net=Tiny(len(words)); net.load_state_dict(torch.load('out/ckpt-9000.pt',map_location='cpu')); net.eval()
def att(t):
    i=torch.tensor([[0]+[ix[w] for w in t.split()]]); keep=[]; net(i,keep); return ['<s>']+t.split(),[b[0][0] for b in keep]
for t in ['the dog lost its red ball . mia found the ball and gave it to the','tom had a red ball and mia had a blue kite . mia flew her','mia lost her kite . she was very']:
    w,A=att(t); print(t)
    for l in range(3):
        for h in range(4):
            a=A[l][h]
            out=[]
            for q in range(1,len(w)):
                j=a[q].argmax().item()
                if j!=0 and a[q,j]>.3: out.append(f'{w[q]}>{w[j]}:{a[q,j]:.1f}')
            print(f'  L{l}H{h}',' '.join(out))
# average behaviour
held=make(400,9,ix); keep=[]; net(held[:,:-1],keep); x=held[:,:-1]; N=x.shape[1]
same=(x[:,:,None]==x[:,None,:]).float().tril(-1)
prevocc=torch.zeros(len(x),N,N)
prevocc[:,:,1:]=(x[:,:,None]==x[:,None,:-1]).float()  # token after an earlier copy
prevocc=prevocc.tril(0)
per=(x==ix['.']).float()
nm=torch.tensor([ix[n] for n in ['tom','ben','sam','leo','max','mia','anna','lily','zoe','emma']]); isn=torch.isin(x,nm).float()
print('head prev self same induct start period names')
for l in range(3):
    for h in range(4):
        a=keep[l][0][:,h]
        print(l,h,*[f'{v:.2f}' for v in [a.diagonal(-1,1,2).mean().item(),a.diagonal(0,1,2).mean().item(),(a*same).sum(-1).mean().item(),(a*prevocc).sum(-1).mean().item(),a[:,:,0].mean().item(),(a*per[:,None]).sum(-1).mean().item(),(a*isn[:,None]).sum(-1).mean().item()]])
