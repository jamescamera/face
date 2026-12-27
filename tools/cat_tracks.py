"""Bake only the joint tracks used by Roam from the Vuena CC0 sample.
From repo root: python tools/cat_tracks.py path/to/animal_cat.glb
Requires NumPy and SciPy. Source revision and licence in README.
"""
import sys
import json,struct,numpy as np
from scipy.spatial.transform import Rotation
b=open(sys.argv[1],"rb").read()
l=struct.unpack_from('<I',b,12)[0];j=json.loads(b[20:20+l]);buf=b[28+l:]
def get(n):
 a=j['accessors'][n];v=j['bufferViews'][a['bufferView']]
 return np.frombuffer(buf,dtype='f',count=a['count']*dict(SCALAR=1,VEC3=3,VEC4=4,MAT4=16)[a['type']],offset=v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(a['count'],-1)
def clip(name):
 a=next(a for a in j['animations'] if a['name']==name)
 d={}
 for c in a['channels']:
  s=a['samplers'][c['sampler']];i=c['target']['node'];d[i,c['target']['path']]=get(s['output'])
 t=max((get(s['input']).flatten() for s in a['samplers']),key=len)
 for k,v in d.items():
  if len(v)!=len(t):
   assert np.allclose(v,v[0])
   d[k]=v[0]
 m={}
 def walk(i,up):
  n=j['nodes'][i]
  def val(key,default):return d.get((i,key),n.get(key,default))
  z=np.tile(np.eye(4),(len(t),1,1));z[:,:3,:3]=Rotation.from_quat(val('rotation',[0,0,0,1])).as_matrix()*np.array(val('scale',[1]*3)).reshape(-1,1,3);z[:,:3,3]=val('translation',[0]*3)
  m[i]=up@z
  for k in n.get('children',[]):walk(k,m[i])
 walk(21,np.eye(4))
 return t,m
out={}
neutral=np.linalg.inv(clip('idle')[1][4][0,:3,:3])
for name in ('idle','idle_alt','walk','run','jump','eat','sit','sleep','attack'):
 t,m=clip(name)
 assert np.allclose(np.diff(t),1/30)
 rot=Rotation.from_matrix(m[4][:,:3,:3]@neutral).as_rotvec()
 # Pelvis and head translation, head rotation, tail sweep and four paw tracks.
 tracks=[m[17][:,1,3],m[4][:,1,3],m[4][:,2,3],*rot.T,m[11][:,0,3]]
 for leg in [6,8,13,15]:
  paw=m[leg][:,:3,3]+m[leg][:,:3,1]*.045
  tracks.extend([paw[:,2],paw[:,1]])
 out[name]=np.rint(np.array(tracks).T*10000).astype(int).tolist()
with open('yoshi/tracks.json','w') as f:json.dump(out,f,separators=(',',':'))
