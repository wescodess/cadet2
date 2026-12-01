"""Retry runner admission once per minute, without retrying a started test run."""
import subprocess,sys,time,datetime
end=time.monotonic()+float(sys.argv[1])
while True:
 result=subprocess.run(sys.argv[2:],capture_output=True,text=True)
 output=result.stdout+result.stderr
 print(datetime.datetime.now(datetime.timezone.utc).isoformat(),output.strip(),flush=True)
 refused='lease not taken' in output or 'browser.lock is held' in output
 if not refused:raise SystemExit(result.returncode)
 if time.monotonic()+60>end:raise SystemExit('Lease admission retry window exhausted')
 time.sleep(60)
