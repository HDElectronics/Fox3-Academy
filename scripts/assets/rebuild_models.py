"""Rebuild original source art and optimized assets from the repository's preferred sources.
python3 scripts/assets/rebuild_models.py --blender /path/to/blender --work /tmp/fox3-models [--only r77]
"""
import argparse,json,shutil,subprocess,sys,os
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
p=argparse.ArgumentParser();p.add_argument('--blender',default='blender');p.add_argument('--work',type=Path,required=True);p.add_argument('--out',type=Path,default=ROOT/'src/assets/models');p.add_argument('--only',nargs='*');a=p.parse_args()
catalog=json.loads((ROOT/'scripts/assets/catalog.json').read_text());selected={r['id'] for r in catalog} if not a.only else set(a.only)
assert selected<=set(r['id'] for r in catalog),'Unknown asset ID'
# A reviewed paint recipe supersedes its vertex-colour predecessor. Never overwrite it in a fleet rebuild.
painted = sorted(i for i in selected if (ROOT/'scripts/assets/painted/notes'/f'{i}.json').exists())
if painted:
 subprocess.run([sys.executable,str(ROOT/'scripts/assets/build_painted.py'),'--work',str(a.work),'--out',str(a.out),'--only',*painted],env={**os.environ,'BLENDER':a.blender},check=True)
 subprocess.run([sys.executable,str(ROOT/'scripts/assets/build_painted.py'),'--manifest','--out',str(a.out),'--only',*painted],check=True)
 selected.difference_update(painted)
 if not selected: sys.exit()
# One generator per line: script under scripts/assets/source, then the ids it writes.
groups=[(script,ids.split()) for script,ids in [
 ('aircraft/hornet/create_fa18c.py','fa18c'),
 ('aircraft/western/create_f15c.py','f15c'),
 ('aircraft/western/create_f16c.py','f16c'),
 ('aircraft/western/create_f14b.py','f14b'),
 ('aircraft/western/create_m2000c.py','m2000c'),
 ('aircraft/eastern/create_jf17.py','jf17'),
 ('aircraft/eastern/create_flanker.py','su27 j11a su33'),
 ('ground/create_ground.py','tank apc truck bunker building sam-site aaa sa10 sa11 sa15'),
 ('ground/create_sam_vehicles.py','sa6-str sa6-tel sa8 sa11-sr sa11-cp sa10-sr sa10-tr'),
 ('aircraft/a10c/create_a10c.py','a10c'),
 ('aircraft/eastern/create_mig29s.py','mig29s'),
 ('aircraft/eastern/create_su25t.py','su25t'),
 ('aircraft/tankers/create_il78m.py','il78m'),
 ('aircraft/tankers/create_kc135.py','kc135'),
 ('aircraft/tankers/create_kc130.py','kc130'),
 ('missiles/create_missiles.py','r27r r27er r27t r27et r77 r73 r60 aim120b aim120c aim7m aim9m aim9x aim54a aim54c sd10 pl5e s530d magic2 vikhr kh25ml kh29l kh29t kh58 agm65 agm88c sa10-missile sa11-missile sa15-missile'),
 ('stores/create_stores.py','fab250 mk82 cbu97 gbu12 gbu38 kab500kr s8 s13 apkws tgp'),
]]
review=a.work.resolve()/'review';review.mkdir(parents=True,exist_ok=True);(review/'fleet.json').write_text(json.dumps(catalog,indent=2)+'\n')
for script,ids in groups:
 ids=[i for i in ids if i in selected]
 if not ids:continue
 output=a.work.resolve()/Path(script).parent;output.mkdir(parents=True,exist_ok=True)
 cmd=[a.blender,'--background','--threads','2','--python',str(ROOT/'scripts/assets/source'/script),'--','--out',str(output)]
 cmd+=['--only',*ids]
 subprocess.run(cmd,check=True)
 for id in ids:
  dst=review/id;dst.mkdir(exist_ok=True)
  src=output/id
  shutil.copy2(src/'model.glb',dst/'model.glb');shutil.copy2(src/'manifest.json',dst/'manifest.json')
subprocess.run([a.blender,'--background','--threads','2','--python',str(ROOT/'scripts/assets/prepare_models.py'),'--','--source',str(review),'--out',str(a.out.resolve()),'--only',*sorted(selected)],check=True)
