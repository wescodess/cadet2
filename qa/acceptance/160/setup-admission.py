"""Arrange synthetic accounts and diagnose admission through public seams."""
import sys,os,pathlib,subprocess
root=pathlib.Path(__file__).resolve().parents[3]
checkout=pathlib.Path(sys.argv[1]);runtime=pathlib.Path(sys.argv[2]);evidence=pathlib.Path(sys.argv[3]);evidence.mkdir(parents=True,exist_ok=True)
os.environ['QA_ACCOUNTS']=str(runtime/'accounts.json');os.environ['QA_EVIDENCE']=str(evidence)
for args in [
 ['node','qa/acceptance/160/accounts.mjs'],
 ['node','qa/acceptance/160/grant.mjs',str(runtime/'accounts.json'),str(checkout),str(runtime/'local.env')],
 ['node','qa/acceptance/160/admission.mjs'],
]:subprocess.run(args,cwd=root,check=True)
