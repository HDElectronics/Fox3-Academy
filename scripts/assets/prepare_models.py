"""Prepare the approved exterior library for Fox3. Visual geometry only.
blender --background --threads 2 --python prepare_models.py -- --source REVIEW --out src/assets/models
"""
import argparse,bpy,json,math,sys,hashlib
from pathlib import Path
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
from pack_glb import pack
p=argparse.ArgumentParser();p.add_argument('--source',type=Path,required=True);p.add_argument('--out',type=Path,required=True);p.add_argument('--only',nargs='*');args=p.parse_args(sys.argv[sys.argv.index('--')+1:]);args.out.mkdir(parents=True,exist_ok=True)
catalog=json.loads((args.source/'fleet.json').read_text());records=[]
for record in catalog:
 id=record['id']
 if args.only and id not in args.only:continue
 bpy.ops.wm.read_factory_settings(use_empty=True)
 source=args.source/id/'model.glb';bpy.ops.import_scene.gltf(filepath=str(source),merge_vertices=True)
 # A paint colour fed by shader nodes does not survive glTF export and comes back as the default, pure white.
 for m in bpy.data.materials:
  shader=m.node_tree and next((n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
  assert not shader or min(shader.inputs['Base Color'].default_value[:3])<.98,f'{id}: material "{m.name}" has no paint colour'
 meshes=[o for o in bpy.context.scene.objects if o.type=='MESH'];pivots={}
 if id=='a10c':
  names=['gear.nose','gear.port','gear.starboard','flap.port','flap.starboard','deceleron.port.upper','deceleron.port.lower','deceleron.starboard.upper','deceleron.starboard.lower']
  for name in names:
   ob=bpy.data.objects.get(name);assert ob,name;pivots[name]=ob.matrix_world.copy()
 if id=='f14b':
  for name in ['wing.swing.port','wing.swing.starboard']:
   ob=bpy.data.objects.get(name);assert ob,name;pivots[name]=ob.matrix_world.copy()
 # Hinges authored by source/aircraft/jetkit.py: each keeps its node and its drive, axis and travel (see src/render/jetRig.ts).
 rig={o.name:{k:(list(o[k]) if k=='fox3_axis' else o[k]) for k in ('fox3_drive','fox3_axis','fox3_travel')} for o in bpy.context.scene.objects if 'fox3_drive' in o}
 carried={name:bpy.data.objects[name].parent.name for name in rig if bpy.data.objects[name].parent and bpy.data.objects[name].parent.name in rig}
 for name in rig:pivots[name]=bpy.data.objects[name].matrix_world.copy()
 def part(o):
  if o.parent and o.parent.name in rig:return o.parent.name
  if id=='a10c':
   parent=o.parent
   while parent:
    if parent.name in pivots:return parent.name
    parent=parent.parent
  if id=='f14b':
   for name in pivots:
    if o.name.startswith(name):return name
  return 'static'
 groups={}
 triangles=sum(len(o.data.polygons) for o in meshes)
 target=24000 if id=='fa18c' else (18000 if record['category']=='aircraft' else (12000 if record['category']=='ground' else 4000))
 ratio=min(1,target/max(1,triangles))
 for o in meshes:
  key=part(o);mat=o.data.materials[0] if o.data.materials else None;world=o.matrix_world.copy();o.parent=None;o.matrix_world=world
  # Preserve local geometry under a separately retained sweep pivot.
  bpy.context.view_layer.objects.active=o;o.select_set(True)
  # Small round parts (wheels, lips, seams) turn ragged when thinned and save nothing.
  if ratio<.95 and len(o.data.polygons)>400:
   mod=o.modifiers.new('display simplification','DECIMATE');mod.ratio=ratio;bpy.ops.object.modifier_apply(modifier=mod.name)
  o.select_set(False)
  groups.setdefault((key,mat.name if mat else 'default'),[]).append(o)
  o.name='source.'+o.name
 # Discard obsolete imported roots, keeping meshes only.
 for o in list(bpy.context.scene.objects):
  if o.type!='MESH':bpy.data.objects.remove(o,do_unlink=True)
 roots={}
 for name,matrix in pivots.items():
  root=bpy.data.objects.new(name,None);bpy.context.scene.collection.objects.link(root);root.matrix_world=matrix;roots[name]=root
  for key,value in rig.get(name,{}).items():root[key]=value
 for name,carrier in carried.items():roots[name].parent=roots[carrier];bpy.context.view_layer.update();roots[name].matrix_world=pivots[name]
 for (key,material),objects in groups.items():
  bpy.ops.object.select_all(action='DESELECT')
  for o in objects:o.select_set(True)
  bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join();o=bpy.context.object;o.name=key+'.'+material
  # Drop unused attributes: these original assets contain no image textures.
  for uv in list(o.data.uv_layers):o.data.uv_layers.remove(uv)
  # Shade smooth across gentle bends only, weighted by face size: caps and edges must not darken the flat skin beside them.
  if o.data.has_custom_normals:bpy.ops.mesh.customdata_custom_splitnormals_clear()
  bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35),keep_sharp_edges=False)
  weigh=o.modifiers.new('face weighted normals','WEIGHTED_NORMAL');weigh.keep_sharp=True;bpy.ops.object.modifier_apply(modifier=weigh.name)
  if key in roots:
   world=o.matrix_world.copy();o.parent=roots[key];o.matrix_world=world
 bpy.context.view_layer.update()
 bpy.ops.object.select_all(action='SELECT')
 output=args.out/(id+'.glb')
 meta=json.loads((args.source/id/'manifest.json').read_text())
 if 'part_names' in meta:bpy.context.scene['partNames']=meta['part_names']
 bpy.ops.export_scene.gltf(filepath=str(output),export_format='GLB',use_selection=True,export_yup=True,export_texcoords=False,export_normals=True,export_animations=False,export_cameras=False,export_lights=False,export_extras=('part_names' in meta or bool(rig)),export_vertex_color='ACTIVE',export_active_vertex_color_when_no_material=False)
 pack(output)
 meta=json.loads((args.source/id/'manifest.json').read_text())
 records.append({'id':id,'category':record['category'],'name':record['name'],'source_sha256':hashlib.sha256(source.read_bytes()).hexdigest(),'sha256':hashlib.sha256(output.read_bytes()).hexdigest(),'bytes':output.stat().st_size,'references':meta.get('references',meta.get('refs',meta.get('reference_urls',[]))),'source_caveats':meta.get('variant_caveats',meta.get('caveats',[])),'authorship':'Original Fox3 scripted exterior art; no third-party meshes or textures. Distributed under the repository MIT license.'})
 print('PREPARED',id,output.stat().st_size,flush=True)
manifest=args.out/'manifest.json'
if args.only and manifest.exists():
 old=json.loads(manifest.read_text());new={r['id']:r for r in records};records=[new.pop(r['id'],r) for r in old]+list(new.values())
manifest.write_text(json.dumps(records,indent=2)+'\n')
