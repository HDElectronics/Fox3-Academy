"""Order painted meshes for lossless delivery, or quantize an older vertex-colour export:
positions as 16-bit, normals and paint as 8-bit integers,
interleaved (KHR_mesh_quantization, read natively by three.js GLTFLoader). Meshes must be leaf nodes: each gets the
scale and offset that turns its integers back into metres; named pivots stay untouched.
python3 pack_glb.py file.glb [...]    or    pack(path) from prepare_models.py
"""
import json,struct,sys
from pathlib import Path
import numpy as np
TYPES={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
WIDTH={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}

def read(path):
 data=Path(path).read_bytes();size=struct.unpack_from('<I',data,12)[0]
 return json.loads(data[20:20+size]),data[20+size+8:]

def values(doc,blob,index):
 a=doc['accessors'][index];view=doc['bufferViews'][a['bufferView']];kind=TYPES[a['componentType']];n=WIDTH[a['type']]
 start=view.get('byteOffset',0)+a.get('byteOffset',0);stride=view.get('byteStride') or n*np.dtype(kind).itemsize
 raw=np.frombuffer(blob,np.uint8,(a['count']-1)*stride+n*np.dtype(kind).itemsize,start)
 rows=np.lib.stride_tricks.as_strided(raw,(a['count'],n*np.dtype(kind).itemsize),(stride,1)).copy()
 out=rows.view(kind).reshape(a['count'],n)
 return out/np.iinfo(kind).max if a.get('normalized') else out

def order_painted(doc, blob):
    """Permute complete vertices and oriented triangles only. Leave all GLB offsets and metadata intact."""
    body = bytearray(blob)
    for mesh in doc['meshes']:
        for p in mesh['primitives']:
            # Preserve the draw order of overlapping transparent faces.
            if doc['materials'][p['material']].get('alphaMode') == 'BLEND':
                continue
            pos = doc['accessors'][p['attributes']['POSITION']]
            idx = doc['accessors'][p['indices']]
            view = doc['bufferViews'][pos['bufferView']]
            assert view['byteStride'] == 16 and idx['componentType'] in (5123, 5125)
            rows = np.frombuffer(body, 'u1', pos['count'] * 16, view['byteOffset']).reshape(-1, 16)
            faces = np.frombuffer(body, TYPES[idx['componentType']], idx['count'],
                                  doc['bufferViews'][idx['bufferView']]['byteOffset']).reshape(-1, 3)
            # Longitudinal sections on aircraft; on repeated parts sharing charts, group by UV.
            x, y, z = rows.view('<i2')[:, :3].T
            u, v = rows.view('<u2')[:, 6:].T
            shared = len(np.unique(rows.view('<u4')[:, 3])) < len(rows) * .7
            keys = (x, y, z, u, v) if shared else (u, v, x, y, z)
            order = np.lexsort((rows.view('<u4')[:, 2], *keys))
            rows[:] = rows[order]
            inverse = np.empty_like(order)
            inverse[order] = np.arange(len(rows))
            tri = inverse[faces]
            # Cyclic rotation preserves winding. The first index now predicts the other two.
            tri = np.take_along_axis(tri, (tri.argmin(1)[:, None] + np.arange(3)) % 3, axis=1)
            faces[:] = tri[np.lexsort((tri[:, 2], tri[:, 1], tri[:, 0]))]
    return body

def pack(path):
 doc,blob=read(path)
 if doc['scenes'][0].get('extras',{}).get('painted'):
  header=Path(path).read_bytes()[:-len(blob)]
  Path(path).write_bytes(header+order_painted(doc,blob))
  return
 nodes=doc['nodes'];body=bytearray();views=[];accessors=[]
 def view(raw,target,stride=None):
  body.extend(b'\0'*(-len(body)%4));v={'buffer':0,'byteOffset':len(body),'byteLength':len(raw),'target':target}
  if stride:v['byteStride']=stride
  body.extend(raw);views.append(v);return len(views)-1
 for i,node in enumerate(nodes):
  if 'mesh' not in node:continue
  assert not node.get('children') and 'matrix' not in node,'Only leaf meshes with plain transforms can be packed: '+str(node.get('name'))
  mesh=doc['meshes'][node['mesh']]
  assert sum(n.get('mesh')==node['mesh'] for n in nodes)==1,'Shared mesh'
  parts=[(p,values(doc,blob,p['attributes']['POSITION'])) for p in mesh['primitives']]
  low=np.min([v.min(0) for _,v in parts],0);high=np.max([v.max(0) for _,v in parts],0);centre=(low+high)/2;half=float(max(high-low)/2) or 1
  # M x T(centre) x S(half) stays a plain translation, rotation and scale because S is uniform.
  t=np.array(node.get('translation',[0,0,0]),float);s=np.array(node.get('scale',[1,1,1]),float);q=np.array(node.get('rotation',[0,0,0,1]),float)
  c=centre*s;c=c+2*np.cross(q[:3],np.cross(q[:3],c)+q[3]*c)
  node['translation']=[float(v) for v in t+c];node['scale']=[float(v) for v in s*half]
  for p,pos in parts:
   normal=values(doc,blob,p['attributes']['NORMAL']);colour=p['attributes'].get('COLOR_0');n=len(pos)
   row=[('p','<i2',(4,)),('n','i1',(4,))]+([('c','u1',(4,))] if colour is not None else [])
   v=np.zeros(n,row);v['p'][:,:3]=np.round((pos-centre)/half*32767);v['n'][:,:3]=np.round(normal*127)
   if colour is not None:v['c'][:,:3]=np.round(np.clip(values(doc,blob,colour)[:,:3],0,1)*255);v['c'][:,3]=255
   vertex=view(v.tobytes(),34962,v.dtype.itemsize)
   ints=v['p'][:,:3];accessors.append({'bufferView':vertex,'componentType':5122,'normalized':True,'count':n,'type':'VEC3','min':[int(x) for x in ints.min(0)],'max':[int(x) for x in ints.max(0)]})
   made={'POSITION':len(accessors)-1};accessors.append({'bufferView':vertex,'byteOffset':8,'componentType':5120,'normalized':True,'count':n,'type':'VEC3'});made['NORMAL']=len(accessors)-1
   if colour is not None:accessors.append({'bufferView':vertex,'byteOffset':12,'componentType':5121,'normalized':True,'count':n,'type':'VEC3'});made['COLOR_0']=len(accessors)-1
   index=values(doc,blob,p['indices']).ravel();wide=n>65535;p['attributes']=made
   accessors.append({'bufferView':view(index.astype('<u4' if wide else '<u2').tobytes(),34963),'componentType':5125 if wide else 5123,'count':len(index),'type':'SCALAR'});p['indices']=len(accessors)-1
 body.extend(b'\0'*(-len(body)%4))
 doc['accessors'],doc['bufferViews'],doc['buffers']=accessors,views,[{'byteLength':len(body)}]
 for key in ('extensionsUsed','extensionsRequired'):doc[key]=sorted({*doc.get(key,[]),'KHR_mesh_quantization'})
 text=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode();text+=b' '*(-len(text)%4)
 Path(path).write_bytes(struct.pack('<III',0x46546C67,2,28+len(text)+len(body))+struct.pack('<II',len(text),0x4E4F534A)+text+struct.pack('<II',len(body),0x004E4942)+bytes(body))

if __name__=='__main__':
 for name in sys.argv[1:]:pack(name)
