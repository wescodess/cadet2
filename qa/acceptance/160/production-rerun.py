"""Build and exercise the pinned production artifact under the held runtime lease."""
import os,sys,pathlib,subprocess,json,time
q=pathlib.Path(__file__).resolve().parents[3]
checkout=pathlib.Path(sys.argv[1]); runtime=pathlib.Path(sys.argv[2]); evidence=pathlib.Path(sys.argv[3])
runtime.mkdir(parents=True,exist_ok=True)
(runtime/'seed-audit').touch()
while os.getloadavg()[0]>15: time.sleep(60)
env=dict(os.environ)
for key in ['NUXT_HUB_DB_DATA_DIR','QA_DB_DIR','CONVEX_DEPLOYMENT','QA_BASE_RUNTIME_LAYER']: env.pop(key,None)
build=subprocess.run(['pnpm','build'],cwd=checkout,env=env)
(runtime/'build-result.json').write_text(json.dumps({'exit':build.returncode}))
if build.returncode: raise SystemExit(build.returncode)
(runtime/'command.json').write_text(json.dumps({'cwd':str(q),'args':['python3',str(q/'qa/acceptance/160/rerun.py'),str(checkout),str(runtime),str(evidence),'production']}))
result=subprocess.run(['python3',str(q/'qa/acceptance/160/stack.py'),str(checkout),str(runtime),'production'],env=env)
child=json.loads((runtime/'result.json').read_text()) if (runtime/'result.json').exists() else {'exit':1}
raise SystemExit(result.returncode or child['exit'])
