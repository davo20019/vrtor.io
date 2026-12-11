#!/bin/sh
# Textures and model into the app. Sizes are what a headset's memory can hold at once.
cd "$(dirname "$0")" && APP=../../apps/taj/public && mkdir -p $APP/tex $APP/models
[ "$1" = all ] && .venv/bin/python textures.py
blender -b --factory-startup --python build.py -- out/taj.glb 2>&1 | grep -E "^(wrote|Traceback|Error|  File)|Error:" 
cp out/taj.glb $APP/models/taj.glb
.venv/bin/python - $APP/tex <<'P'
import cv2,sys,os,glob
W=dict(pish=3072,bay=1200,mosque=2400,gate=2400,trim=3072,panels=3072,marble=2048,mortar=1536,floor=1536,sand=1024,pave=1024,grass=512,infloor=1024,hall=1536,leaf=512)
Q=[cv2.IMWRITE_WEBP_QUALITY,78]
for f in glob.glob(sys.argv[1]+'/*'): os.remove(f)
for n,w in W.items():
    a=cv2.imread('out/tex/%s.jpg'%n); h=round(a.shape[0]*w/a.shape[1]); a=a if a.shape[1]==w else cv2.resize(a,(w,h),interpolation=cv2.INTER_AREA); cv2.imwrite(sys.argv[1]+'/%s.webp'%n,a,Q)
a=cv2.imread('out/tex/jali.png',-1); cv2.imwrite(sys.argv[1]+'/jali.webp',cv2.resize(a,(600,950),interpolation=cv2.INTER_AREA),Q)
P
du -sh $APP/tex $APP/models
