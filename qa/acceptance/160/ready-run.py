"""Wait for load admission and warm the dev specimen before the final matrix."""
import os,sys,pathlib,subprocess,json,time
root=pathlib.Path(__file__).resolve().parents[3];checkout=pathlib.Path(sys.argv[1]);runtime=pathlib.Path(sys.argv[2]);evidence=pathlib.Path(sys.argv[3])
def hold():
 while os.getloadavg()[0]>15:
  print('Holding browser batch: load1 exceeds 15',flush=True);time.sleep(60)
hold()
env={**os.environ,'QA_DESIGN_RECORD_ROOT':str(checkout),'QA_URL':'http://127.0.0.1:3000','QA_MODE':'dev','QA_EVIDENCE':str(evidence/'candidate-warmup'),'QA_AXE':'/Users/wesleyukadike/.orchestrate/scratch/cadet2-review-171-r1-evidence/axe/node_modules/axe-core/axe.min.js'}
subprocess.run(['node','qa/acceptance/160/inspect.mjs'],cwd=root,env=env,check=True)
hold();env['QA_EVIDENCE']=str(evidence/'candidate-final-ready')
result=subprocess.run(['pnpm','exec','playwright','test','-c','qa/acceptance/160/playwright.config.ts','--grep','J160-01|J160-03|J160-05|J160-06|J160-08|J160-09'],cwd=root,env=env)
(runtime/'final-matrix.json').write_text(json.dumps({'exit':result.returncode}))
hold()
subprocess.run(['python3','qa/acceptance/160/setup-admission.py',str(checkout),str(runtime),str(evidence/'candidate-final-admission')],cwd=root,check=True)
raise SystemExit(result.returncode)
