import os,pathlib,subprocess,time,sys
while os.getloadavg()[0]>15:
 print('Holding changed control check: load1 exceeds 15',flush=True);time.sleep(60)
root=pathlib.Path(__file__).resolve().parents[3]
env={**os.environ,'QA_URL':'http://127.0.0.1:3000','QA_MODE':'dev','QA_EVIDENCE':sys.argv[1]}
raise SystemExit(subprocess.run(['pnpm','exec','playwright','test','-c','qa/acceptance/160/playwright.config.ts','--grep',sys.argv[2] if len(sys.argv)>2 else 'J160-08'],cwd=root,env=env).returncode)
