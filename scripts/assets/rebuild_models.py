"""Rebuild original source art and optimized assets from the repository's preferred sources.
python3 scripts/assets/rebuild_models.py --blender /path/to/blender --work /tmp/fox3-models [--only r77]
"""
import argparse,json,shutil,subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
p=argparse.ArgumentParser();p.add_argument('--blender',default='blender');p.add_argument('--work',type=Path,required=True);p.add_argument('--out',type=Path,default=ROOT/'src/assets/models');p.add_argument('--only',nargs='*');a=p.parse_args()
catalog=json.loads((ROOT/'scripts/assets/catalog.json').read_text());selected={r['id'] for r in catalog} if not a.only else set(a.only)
assert selected<=set(r['id'] for r in catalog),'Unknown asset ID'
groups=[('aircraft/a10c/create_a10c.py',['a10c']),('aircraft/hornet/create_hornet.py',['fa18c']),('aircraft/western/generate_fleet.py','f15c f16c f14b jf17 m2000c'.split()),('aircraft/eastern/create_fleet.py','su27 su33 j11a mig29s'.split()),('aircraft/eastern/create_su25t.py',['su25t']),('missiles/generate_missiles.py','r27r r27er r27t r27et r77 r73 aim120b aim120c aim7m aim9m aim9x aim54a aim54c sd10 pl5e s530d magic2'.split()),('stores/generate_stores.py','vikhr kh25ml kh29l kh29t kh58 sa10-missile sa11-missile sa15-missile r60 s8 s13 kab500kr fab250 gbu12 gbu38 agm65 apkws mk82 cbu97 tgp'.split()),('ground/generate_ground.py','tank apc truck bunker building sam-site aaa sa10 sa11 sa15'.split())]
review=a.work.resolve()/'review';review.mkdir(parents=True,exist_ok=True);(review/'fleet.json').write_text(json.dumps(catalog,indent=2)+'\n')
# Redrawn models: these generators take over from the older family scripts named above.
own={'fa18c':'aircraft/hornet/create_fa18c.py','f15c':'aircraft/western/create_f15c.py','f16c':'aircraft/western/create_f16c.py','f14b':'aircraft/western/create_f14b.py',
 'm2000c':'aircraft/western/create_m2000c.py','jf17':'aircraft/eastern/create_jf17.py','su27':'aircraft/eastern/create_flanker.py','j11a':'aircraft/eastern/create_flanker.py','su33':'aircraft/eastern/create_flanker.py',
 **dict.fromkeys('tank apc truck bunker building sam-site aaa sa10 sa11 sa15'.split(),'ground/create_ground.py')}
groups=[(script,[i for i in ids if i not in own]) for script,ids in groups]
groups+=[(script,[i for i in own if own[i]==script]) for script in dict.fromkeys(own.values())]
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
