import os,pathlib,subprocess,time
root=pathlib.Path(__file__).resolve().parents[3]
out=pathlib.Path('/Users/wesleyukadike/.orchestrate/scratch/cadet2-qa-171-accept-160')
subprocess.run(['node',str(root/'qa/acceptance/160/artifact.mjs'),str(out/'candidate'),str(out/'candidate-artifact.json')],check=True)
subprocess.run(['pnpm','exec','prettier','--write','qa/acceptance/160'],cwd=root,check=True)
while os.getloadavg()[0]>15:
 print('Holding base build: load1 exceeds 15',flush=True);time.sleep(60)
env=dict(os.environ)
for key in ['NUXT_HUB_DB_DATA_DIR','QA_DB_DIR','CONVEX_DEPLOYMENT']:env.pop(key,None)
with (out/'base-build.log').open('w') as log:
 result=subprocess.run(['pnpm','build'],cwd=root,env=env,stdout=log,stderr=subprocess.STDOUT)
(out/'base-build.status').write_text(str(result.returncode))
raise SystemExit(result.returncode)
