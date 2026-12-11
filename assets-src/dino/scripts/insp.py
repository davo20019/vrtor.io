import json,struct,sys
for f in sys.argv[1:]:
    b=open(f,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n])
    print(f, j['asset'], [ (i.get('mimeType'),i.get('name'), j['bufferViews'][i['bufferView']]['byteLength'] if 'bufferView' in i else i.get('uri')) for i in j.get('images',[])])
    print(j['materials'], j['nodes'], j['meshes'])
    print([ (a['count'],a['type'],a.get('min'),a.get('max')) for a in j['accessors']])
    for k,i in enumerate(j.get('images',[])):
        bv=j['bufferViews'][i['bufferView']]; o=20+n+8+bv.get('byteOffset',0)
        ext=i['mimeType'].split('/')[1]; open(f'{f.split("/")[-1][:6]}-{k}.{ext}','wb').write(b[o:o+bv['byteLength']])
