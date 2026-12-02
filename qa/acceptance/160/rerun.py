import os,sys,pathlib,subprocess,json,time
root=pathlib.Path(__file__).resolve().parents[3]
checkout=pathlib.Path(sys.argv[1]);runtime=pathlib.Path(sys.argv[2]);evidence=pathlib.Path(sys.argv[3]);phase=sys.argv[4]
env={**os.environ,'QA_URL':'http://127.0.0.1:3100','QA_MODE':'dev','QA_DESIGN_RECORD_ROOT':str(checkout),'QA_ACCOUNTS':str(runtime/'accounts.json'),'QA_AXE':'/Users/wesleyukadike/.orchestrate/scratch/cadet2-review-171-r1-evidence/axe/node_modules/axe-core/axe.min.js'}
results=[]
def run(label,args):
 while os.getloadavg()[0]>15: print('Holding heavy stage '+label,flush=True);time.sleep(60)
 env['QA_EVIDENCE']=str(evidence/label)
 (evidence/label).mkdir(parents=True,exist_ok=True)
 result=subprocess.run(args,cwd=root,env=env)
 results.append({'stage':label,'exit':result.returncode})
 (runtime/'stages.json').write_text(json.dumps(results,indent=2))
 return result.returncode
if phase=='candidate':

 run('warmup',['node','qa/acceptance/160/inspect.mjs'])
 run('composed-smoke',['pnpm','exec','playwright','test','-c','qa/acceptance/160/playwright.config.ts','--grep','J160-01'])
 run('zoom-reflow',['pnpm','exec','playwright','test','-c','qa/acceptance/160/playwright.config.ts','--grep','J160-10|J160-11'])
if phase=='candidate':
 (runtime/'stop').write_text('Dev journeys completed')
 raise SystemExit(1 if any(r['exit'] for r in results) else 0)
if run('accounts',['node','qa/acceptance/160/accounts.mjs']): raise SystemExit('Account setup failed')
if run('grants',['node','qa/acceptance/160/grant.mjs',str(runtime/'accounts.json'),str(checkout),str(runtime/'local.env')]):raise SystemExit('Grant setup failed')
if run('seed',['node','qa/acceptance/160/seed-audit.mjs',str(checkout),str(runtime)]):raise SystemExit('Audit setup failed')
env['QA_MODE']='production'
run('production-exclusion',['pnpm','exec','playwright','test','-c','qa/acceptance/160/playwright.config.ts','--grep','J160-02'])
run('audit',['pnpm','exec','playwright','test','-c','qa/acceptance/160/playwright.config.ts','--grep','J160-12'])
(runtime/'stop').write_text('Focused browser phase completed')

raise SystemExit(1 if any(r['exit'] for r in results) else 0)
