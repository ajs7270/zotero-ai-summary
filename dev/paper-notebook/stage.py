"""Stage a profile-bound development build. Never installs in the default profile."""
import argparse, json, os, shutil, time, zipfile
from pathlib import Path

here = Path(__file__).resolve().parent
plugin = here.parents[1] / 'plugin'
addon = 'paper-notebook-test@local'
parser = argparse.ArgumentParser()
parser.add_argument('destination',type=Path)
parser.add_argument('bundle',type=Path)
parser.add_argument('--probe',action='store_true')
parser.add_argument('--extra-pdf',type=Path)
args=parser.parse_args()
os.umask(0o077)
root=args.destination.resolve()
marker=root/'.paper-notebook-lab'
if root.exists() and not marker.is_file():
    raise SystemExit('Use an unused directory or a previously staged lab.')
root.mkdir(parents=True,exist_ok=True)
if not marker.exists():
    marker.write_text(str(root)+'\n'+('preview' if not args.probe else 'checks'))
if marker.read_text()!=str(root)+'\n'+('preview' if not args.probe else 'checks'):
    raise SystemExit('Profile marker does not match the destination.')
profile,data,fixtures,notebooks=[root/k for k in ('profile','data','fixtures','notebooks')]
for folder in [profile,data,fixtures,notebooks,profile/'extensions']:
    if folder.is_symlink():raise SystemExit('Refusing redirected path')
    folder.mkdir(exist_ok=True)
if (profile/'.parentlock').exists():
    import fcntl
    with (profile/'.parentlock').open('rb+') as lock:
        fcntl.lockf(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
# The test library only needs PDFs. The publication directory is independent of
# the XPI, and restaging the extension never rolls back a newer notebook.
import hashlib
for name in ('classification','dagger'):
    pdf=here.parents[1]/'notebook'/'examples'/name/'paper.pdf'
    filename=hashlib.sha256(pdf.read_bytes()).hexdigest()+'.json'
    if not (notebooks/filename).exists():
        shutil.copyfile(args.bundle/'notebooks'/filename,notebooks/filename)
    shutil.copyfile(pdf,fixtures/(name+'.pdf'))
if args.extra_pdf:
    if not args.probe:parser.error('--extra-pdf is for automated checks')
    shutil.copyfile(args.extra_pdf,fixtures/'extra.pdf')
prefs={
 'extensions.zotero.useDataDir':True,'extensions.zotero.dataDir':str(data),
 'extensions.zotero.sync.autoSync':False,'extensions.zotero.httpServer.enabled':False,
 'extensions.zotero.httpServer.localAPI.enabled':False,
 'extensions.zotero.firstRun2':False,'extensions.zotero.firstRunGuidance':False,
 'extensions.zotero.automaticScraperUpdates':False,
 'extensions.zoteroMacWordIntegration.skipInstallation':True,
 'extensions.zoteroOpenOfficeIntegration.skipInstallation':True,
 'extensions.update.enabled':False,'extensions.startupScanScopes':1,
 'extensions.autoDisableScopes':14,'app.update.auto':False,
 'extensions.zotero.retractions.enabled':False
}
(profile/'user.js').write_text(''.join('user_pref('+json.dumps(k)+', '+json.dumps(v)+');\n' for k,v in prefs.items()))
config={'id':addon,'profile':str(profile),'data':str(data),'fixtures':str(fixtures),'probe':args.probe,
        'notebooks':str(notebooks),'extra':bool(args.extra_pdf)}
manifest=json.loads((plugin/'manifest.json').read_text())
manifest['name']='AI Summary · 논문 필기 노트 (테스트)'
manifest['version']='0.0.2.'+str(int(time.time()))
manifest['applications']['zotero'].update(id=addon,strict_min_version='10.0',strict_max_version='10.*')
manifest['applications']['zotero']['update_url']='https://paper-notebook.invalid/updates.json'
# Use the actual upstream lifecycle in the lab, with a guard before it runs.
src=(plugin/'bootstrap.js').read_text()
for fn in ['startup','shutdown']:
    assert src.count('function '+fn+'(')==1
    src=src.replace('function '+fn+'(', 'function summary_'+fn+'(')
pieces=[src,'const lab = '+json.dumps(config)+';', (args.bundle/'document.js').read_text(),
        (args.bundle/'assets.js').read_text(), (here/'reader.js').read_text(),(here/'overlay.js').read_text(),
        (here/'lab.js').read_text()]
if args.probe:pieces.append((here/'probe.js').read_text())
xpi=profile/'extensions'/(addon+'.xpi')
with zipfile.ZipFile(xpi.with_suffix('.tmp'),'w',compression=zipfile.ZIP_DEFLATED) as z:
    for f in plugin.rglob('*'):
        if f.is_file() and f.name not in ('bootstrap.js','manifest.json','.DS_Store'):
            z.write(f,f.relative_to(plugin))
    z.writestr('manifest.json',json.dumps(manifest))
    z.writestr('bootstrap.js','\n;\n'.join(pieces))
    for lang in ['en-US','ko-KR']:
        z.writestr('locale/'+lang+'/paper-notebook.ftl',
            'pn-section =\n    .label = 논문 필기 노트 · 테스트\n    .tooltiptext = 논문 필기 노트\n')
    z.write(args.bundle/'pen-license.txt','pen-license.txt')
os.replace(xpi.with_suffix('.tmp'),xpi)
print('Test profile staged:',root,manifest['version'],args.probe)
