"""Run #190 browser commands with the required bounded lease retry."""
import os
import subprocess
import sys
import time

runner = '/Users/wesleyukadike/.orchestrate/scripts/cadet2-run'
for attempt in range(121):
    if os.getloadavg()[0] > 15:
        print('Holding browser run: load1 exceeds 15', flush=True)
    else:
        result = subprocess.run([runner, '--lease', 'qa-190', *sys.argv[1:]], text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        print(result.stdout, end='', flush=True)
        if 'is held;' not in result.stdout and 'lease not taken' not in result.stdout:
            sys.exit(result.returncode)
    if attempt < 120:
        time.sleep(60)
sys.exit('Browser lease unavailable after 120 minutes')
