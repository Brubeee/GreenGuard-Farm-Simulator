"""Rebuild compact metre-scale glTF with Python, numpy and fast-simplification 0.2.
Run cad_extract.py first. All transforms are rigid, inferred from mounting faces.
Each numbered mesh is the newer print-kit geometry in the older FreeCAD frame.
"""
from pathlib import Path
import numpy as np
from fast_simplification import simplify
import json, struct, hashlib
base=Path(__file__).resolve().parents[1]
cad=base.parent/'Greenguard final/output/GreenGuard-Rover/cad'
out=base/'qa/cad-source'
def load(p):
 a=np.fromfile(p,dtype=np.dtype([('norm','<f4',(3,)),('xyz','<f4',(3,3)),('attr','<u2')]),offset=84)
 return a['xyz'].astype(float).reshape(-1,3)
# Signed permutations of the STL's XYZ, then offsets in FreeCAD millimetres.
placements=[
 ((1,2,3),(-65,-83,70)), ((1,-2,-3),(-65,42.98,70)),
 ((1,-2,-3),(56.01,19,70)), ((1,-2,-3),(112,19,70)),
 ((2,-1,3),(-145,80,70)), ((2,1,-3),(-140,-42.98,70)),
 ((-2,-3,1),(-70,-70,25)), ((-2,3,-1),(-70,70,70)),
 (None,(100,0,23)), ((3,-2,1),(0,80,131)), ((3,-2,1),(-145,80,131)),
 ((-3,2,1),(-28,-8,82)), ((-3,2,1),(-30.8,-14,200)),
 ((3,-2,1),(-30.8,14,305)), ((-3,2,1),(-17,-20,88)),
 ((-3,2,1),(-14.8,-14,391)), ((2,-1,3),(-74.785,-63.2,71.6)),
 ((2,-1,3),(-74.785,72.8,71.6))]
gl={'asset':{'version':'2.0','generator':'GreenGuard Neptune 3 Pro CAD to glTF'},'scenes':[{'nodes':[]}],'scene':0,'nodes':[],'meshes':[],'accessors':[],'bufferViews':[],'materials':[]}
buf=bytearray()
report=[]
def acc(a,idx=False):
 while len(buf)%4:buf.extend(b'\0')
 gl['bufferViews'].append(dict(buffer=0,byteOffset=len(buf),byteLength=a.nbytes,target=34963 if idx else 34962))
 gl['accessors'].append(dict(bufferView=len(gl['bufferViews'])-1,componentType=5123 if idx else 5126,count=len(a),type='SCALAR' if idx else 'VEC3',min=np.atleast_1d(a.min(axis=0)).tolist(),max=np.atleast_1d(a.max(axis=0)).tolist()))
 buf.extend(a.tobytes())
 return len(gl['accessors'])-1
for col,metal,rough in [([.021,.17,.071],.12,.4),([.44,.52,.46],.22,.42),([.014,.025,.021],.12,.6),([.16,.19,.18],.55,.36),([.06,.095,.09],.15,.55),([.02,.035,.04],.19,.25)]:
 gl['materials'].append({'pbrMetallicRoughness':{'baseColorFactor':col+[1],'metallicFactor':metal,'roughnessFactor':rough}})
def add(p,a,i=0):
 name=p.stem.replace(' ','_').removesuffix('_done')
 if i==18:name+='_other'
 if i in (12,13,14,16) or name.startswith('REF_Phone'):
  # Quarter turn around mast. Shift the phone up 1 mm for the thicker jaw.
  if name.startswith('REF_Phone'):a[:,2]+=1
  a[:,0],a[:,1]=(-35-a[:,1]),(a[:,0]+35)
 # Named Right in CAD lies at positive CAD Y. Reflect winding for WebGL.
 pos=(a[:,[1,2,0]]*[1,1,-1]+[0,12,0])
 lo,hi=pos.min(0),pos.max(0)
 center=(lo+hi)/2
 if '_Wheel_' in name:center[1]=35
 verts,idx=np.unique(np.round(pos-center,4),axis=0,return_inverse=True)
 faces=idx.reshape(-1,3)[:,[0,2,1]].astype(np.int32)
 if i in (1,5):
  verts,faces=simplify(verts,faces,target_count=11000 if i==1 else 5500,agg=7)
 assert len(verts)<65536
 # Smooth round features only. Split normals where the triangle's direction
 # diverges too far from the adjacent average, e.g. the edges of cutouts.
 v=verts[faces]; normal=np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0])
 def norm(n):return n/np.maximum(np.linalg.norm(n,axis=-1,keepdims=True),1e-10)
 normal=norm(normal)
 avg=np.zeros_like(verts)
 np.add.at(avg,faces.reshape(-1),np.repeat(normal,3,axis=0))
 avg=norm(avg)[faces]
 n=np.where((avg*normal[:,None,:]).sum(axis=2,keepdims=True)>.90,avg,normal[:,None,:])
 vn,f=np.unique(np.column_stack((v.reshape(-1,3),n.reshape(-1,3).round(6))),axis=0,return_inverse=True)
 assert len(vn)<65536
 mat=0
 if i in (10,11):mat=1
 elif i in (12,13,14,15,16):mat=2
 elif i==0:
  mat=3 if any(k in name for k in ['_Steel','_Motor','_Metal','_Bracket','_Shaft','_Ultrasonic']) else 4
  if 'Wheel' in name:mat=2
  if 'Phone' in name or 'Lens' in name:mat=5
 part='esp'
 if any(k in name for k in ('Wheel','Motor','Bracket','Shaft','Rocker','Pivot')): part='wheels'
 if 'Ultrasonic' in name:part='sonar'
 if 'GPS' in name:part='gps'
 if 'Waveshare' in name or 'Lens' in name:part='front'
 if 'Phone' in name or 'Mast' in name:part='phone'
 attrs={'POSITION':acc((vn[:,:3]*.001).astype('<f4')),'NORMAL':acc(vn[:,3:].astype('<f4'))}
 gl['meshes'].append({'name':name,'primitives':[{'attributes':attrs,'indices':acc(f.ravel().astype('<u2'),True),'material':mat}]})
 gl['scenes'][0]['nodes'].append(len(gl['nodes']))
 gl['nodes'].append(dict(name=name,mesh=len(gl['meshes'])-1,translation=(center*.001).tolist(),extras={'part':part,'printID':i,'cadName':name}))
 report.append(dict(name=name,source=p.name,sha256=hashlib.sha256(p.read_bytes()).hexdigest(),bounds_mm=[lo.round(3).tolist(),hi.round(3).tolist()],triangles=len(faces),original_triangles=len(a)//3))
for i,(axes,offset) in enumerate(placements,1):
 p=next((cad/'print-ready').glob('%02d*'%min(i,17)))
 a=load(p)
 if axes:
  r=np.array(axes)
  assert np.linalg.det(np.eye(3)[abs(r)-1]*np.sign(r)[:,None])>0
  a=a[:,abs(r)-1]*np.sign(r)
 else:
  a=(a-(a.max(0)+a.min(0))*[.5,.5,0])@np.array([[1,1,0],[-1,1,0],[0,0,2**.5]])/2**.5
 add(p,a+offset,i)
for p in sorted(out.glob('REF*.stl')):add(p,load(p))
while len(buf)%4:buf.extend(b'\0')
gl['buffers']=[{'byteLength':len(buf)}]
s=json.dumps(gl,separators=(',',':')).encode()
s+=b' '*((-len(s))%4)
(base/'web/assets/rover.glb').write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(buf)+len(s),len(s),b'JSON')+s+struct.pack('<I4s',len(buf),b'BIN\0')+buf)
(base/'qa/cad-report.json').write_text(json.dumps(report,indent=2))
print(len(report),'objects',sum(p['triangles'] for p in report),'triangles',len(buf),'binary bytes')

