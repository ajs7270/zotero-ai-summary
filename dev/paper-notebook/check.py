"""Run native read and publication checks with disposable, local-only profiles."""
import argparse
import json
import os
from pathlib import Path
import subprocess
import sys
import time
import hashlib

here=Path(__file__).resolve().parent
notebook=here.parents[1]/"notebook"
sys.path.insert(0,str(notebook/"tests"))
from synthetic import write_sources

cli=argparse.ArgumentParser()
cli.add_argument("directory",type=Path,help="An unused directory for the new test profile")
cli.add_argument("--zotero",type=Path,default=Path("/Applications/Zotero.app/Contents/MacOS/zotero"))
args=cli.parse_args()
lab=args.directory.resolve()
if lab.exists():
    sys.exit("Choose a new verification directory.")
src=lab.with_name(lab.name+"-sources")
src.mkdir(parents=True,exist_ok=False)
write_sources(src)
subprocess.run([sys.executable,"-B",here/"stage.py",lab,notebook/"dist","--probe","--extra-pdf",src/"paper.pdf"],check=True)
events=lab/"profile/notebook-events.jsonl"
plugin=lab/"profile/extensions/paper-notebook-test@local.xpi"
initial=hashlib.sha256(plugin.read_bytes()).digest()
def publish(phase):
    if phase=="summary":
        file=src/'summary.md'
        file.write_text(file.read_text().replace('가상 실험에서 길이','한 장 부족 · 가상 실험에서 길이'))
    if phase=="lesson":
        file=src/'pinpoint-lesson.md'
        file.write_text(file.read_text().replace('종이띠의 길이는 137mm이고','자투리 검산 · 종이띠의 길이는 137mm이고'))
    subprocess.run([sys.executable,"-B",notebook/"tools/compose.py","publish",src,"--lab",lab],check=True)

seen=set()
def poll():
    log=[json.loads(line) for line in events.read_text().splitlines()] if events.exists() else []
    for e in log:
        if e["event"] in ("frame-error","error","capture-failed"):
            raise RuntimeError(e)
        if e["event"]=="request" and e["phase"] not in seen:
            seen.add(e["phase"])
            publish(e["phase"])
    return log

env=dict(os.environ,MOZ_HEADLESS_WIDTH="1512",MOZ_HEADLESS_HEIGHT="1050")
with (lab/"run.log").open("w") as logfile:
    proc=subprocess.Popen([args.zotero,"-no-remote","-new-instance","-headless","-profile",lab/"profile","-datadir",lab/"data"],env=env,stdout=logfile,stderr=subprocess.STDOUT)
    deadline=time.monotonic()+110
    try:
        while proc.poll() is None:
            poll()
            if time.monotonic()>deadline:raise TimeoutError("Zotero checks did not finish")
            time.sleep(.15)
        log=poll()
    finally:
        if proc.poll() is None:
            try:proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                proc.terminate()
                proc.wait(timeout=8)
assert proc.returncode==0
assert initial==hashlib.sha256(plugin.read_bytes()).digest()
assert [e["phase"] for e in log if e["event"]=="reloaded"]==["first","summary","lesson"]
assert sum(e["event"]=="passed" for e in log)==2
assert sum(e["event"]=="cleared" for e in log)==2
assert any(e["event"]=="complete" for e in log)
assert all(e["bottom"]<=8 and abs(e["top"])<=2 for e in log if e["event"] in ("viewport","layout"))
print('Two paired readings, navigation, cue expiry, new PDF and both live refreshes passed. Extension hash unchanged.')
