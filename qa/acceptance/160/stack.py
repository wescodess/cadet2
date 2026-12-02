"""Disposable synthetic stack; invoke only inside cadet2-run with lease qa-160d."""
import os, sys, json, subprocess, time, pathlib, urllib.request, signal
root=pathlib.Path(sys.argv[1]).resolve(); out=pathlib.Path(sys.argv[2]).resolve(); mode=sys.argv[3]
out.mkdir(parents=True,exist_ok=True)
os.environ.update(NUXT_PUBLIC_SITE_URL='http://127.0.0.1:3100',CONVEX_SITE_URL='http://127.0.0.1:3100')
children=[]
def run(args, cwd=root):
 subprocess.run(args,cwd=cwd,check=True)
def spawn(args,cwd=root):
 p=subprocess.Popen(args,cwd=cwd); children.append(p); return p
def ready(url):
 for _ in range(600):
  try:
   urllib.request.urlopen(url,timeout=2); return
  except Exception: time.sleep(1)
 raise RuntimeError('not ready: '+url)
try:
 cache=pathlib.Path.home()/'.cache/convex/binaries';cache.parent.mkdir(parents=True,exist_ok=True)
 if not cache.exists(): cache.symlink_to('/Users/wesleyukadike/.cache/convex/binaries')
 os.environ['CONVEX_AGENT_MODE']='anonymous'
 os.environ['NUXT_PUBLIC_CONVEX_URL']='http://127.0.0.1:3310'
 os.environ['CONVEX_URL']='http://127.0.0.1:3310'
 configpath=root/'.convex/local/default/config.json'
 if not configpath.exists():
  subprocess.run(['node',str(root/'node_modules/convex/bin/main.js'),'dev','--local','--once','--codegen','disable','--typecheck','disable'],cwd=root)
  if not configpath.exists():raise RuntimeError('Local deployment initialization did not create configuration')
 config=json.loads(configpath.read_text());d=configpath.parent
 spawn([str(cache/config['backendVersion']/'convex-local-backend'),'--interface','127.0.0.1','--port','3310','--site-proxy-port','3311','--convex-origin','http://127.0.0.1:3310','--convex-site','http://127.0.0.1:3100','--instance-name',config['deploymentName'],'--instance-secret',config['instanceSecret'],'--disable-beacon','--local-storage',str(d/'convex_local_storage'),str(d/'convex_local_backend.sqlite3')])
 ready('http://127.0.0.1:3310/version')
 env=out/'local.env';env.write_text('CONVEX_SELF_HOSTED_URL=http://127.0.0.1:3310\nCONVEX_SELF_HOSTED_ADMIN_KEY='+config['adminKey']+'\n');env.chmod(0o600)
 run(['node',str(root/'node_modules/convex/bin/main.js'),'env','set','CADET_AUTH_ISSUER','http://127.0.0.1:3100','--env-file',str(env)])
 run(['node',str(root/'node_modules/convex/bin/main.js'),'deploy','--yes','--codegen','disable','--typecheck','disable','--env-file',str(env)])
 os.environ['CONVEX_ADMIN_KEY']=config['adminKey']
 db=out/'db' if mode=='dev' else out/'.data/db/pglite-dev'
 os.environ['NUXT_HUB_DB_DATA_DIR']=str(db)
 os.environ['QA_DB_DIR']=str(db)
 if (out/'seed-audit').exists(): os.environ['QA_AUDIT_FIXTURE']='1'
 run(['node',str(pathlib.Path(__file__).with_name('init-db.mjs')),str(root)])
 if mode=='dev':
  os.environ.update(CHOKIDAR_USEPOLLING='true',CHOKIDAR_INTERVAL='10000',CHOKIDAR_BINARY_INTERVAL='10000')
  command=['pnpm','dev','--host','127.0.0.1','--port','3100']
  if os.environ.get('QA_BASE_RUNTIME_LAYER'):command.extend(['--extends',os.environ['QA_BASE_RUNTIME_LAYER']])
  spawn(command)
 else:
  os.environ.update(PORT='3100',HOST='127.0.0.1',NODE_ENV='production')
  spawn(['node',str(root/'.output/server/index.mjs')],out)
 ready('http://127.0.0.1:3100/api/auth/get-session')
 (out/'ready').write_text('ready')
 while not (out/'stop').exists():
  queue=out/'command.json'
  if queue.exists():
   command=json.loads(queue.read_text()); queue.unlink()
   with (out/'command.log').open('w') as log:
    result=subprocess.run(command['args'],cwd=command.get('cwd',str(root)),env={**os.environ,**command.get('env',{})},stdout=log,stderr=subprocess.STDOUT)
   (out/'result.json').write_text(json.dumps({'exit':result.returncode}))
  time.sleep(1)
finally:
 for p in reversed(children):p.terminate()
 for p in reversed(children):
  try:p.wait(timeout=10)
  except subprocess.TimeoutExpired:p.kill()
