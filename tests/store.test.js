import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";

test("release packaging requires a version higher than the published version before writing artifacts",()=>{
  const result=spawnSync("python3",["-B","-c",`
from pathlib import Path
from subprocess import CompletedProcess
from zipfile import ZipFile
import json,runpy,shutil,tempfile

packager=runpy.run_path('scripts/package.py')['main']
globals=packager.__globals__
item=globals['STORE_ITEM_ID']

def update(version, app_id=item):
 return CompletedProcess([],0,f'<gupdate xmlns="http://www.google.com/update2/response"><app appid="{app_id}" status="ok"><updatecheck status="ok" version="{version}"/></app></gupdate>','')

with tempfile.TemporaryDirectory(prefix='better-fullscreen-version-check-') as temporary:
 root=Path(temporary)
 globals['ROOT']=root
 shutil.copytree('extension',root/'extension')
 manifest=root/'extension/manifest.json'
 manifest.write_text(json.dumps({**json.loads(manifest.read_text()),'version':'0.3.10'}))
 package_json=root/'package.json'

 def reject(response, message):
  globals['run']=lambda *args,**kwargs:response
  try:
   packager()
  except SystemExit as error:
   assert message in str(error), str(error)
  else:
   raise AssertionError('Packaging should have stopped')
  assert not (root/'artifacts').exists()

 package_json.write_text(json.dumps({'version':'0.3.9'}))
 reject(update('0.3.9'),'Set the same version')
 package_json.write_text(json.dumps({'version':'0.3.10'}))
 reject(update('0.3.10.0'),'must be higher than published version 0.3.10.0')
 reject(update('0.4.0'),'must be higher than published version 0.4.0')
 reject(update('0.3.9','wrong-item'),'Could not verify')
 reject(update('0.3.09'),'Could not verify')
 reject(CompletedProcess([],0,'<broken',''),'Could not verify')
 reject(CompletedProcess([],6,'','DNS lookup failed'),'DNS lookup failed')

 globals['run']=lambda *args,**kwargs:update('0.3.9')
 packager()
 receipt=json.loads((root/'artifacts/manifest.json').read_text())
 assert receipt['published_version_at_build']=='0.3.9'
 with ZipFile(root/'artifacts'/receipt['archive']) as archive:
  assert json.loads(archive.read('manifest.json'))['version']=='0.3.10'
`],{encoding:"utf8"});
  assert.equal(result.status,0,result.stderr||result.stdout);
});

test("store preparation refuses missing or stale capture receipts",()=>{
  const result=spawnSync("python3",["-B","-c",`
from pathlib import Path
import hashlib,json,runpy,shutil,subprocess,sys,tempfile,zipfile
check=runpy.run_path('scripts/prepare-store.py')['screenshot_problems']
source_manifest=json.loads(Path('extension/manifest.json').read_text())
assert source_manifest['version']==json.loads(Path('package.json').read_text())['version']
with tempfile.TemporaryDirectory(prefix='better-fullscreen-store-check-') as temporary:
 root=Path(temporary);folder=root/'store/screenshots';folder.mkdir(parents=True)
 problems,shots=check(root,source_manifest,root/'unused.zip')
 assert problems and not shots
 (folder/'capture.json').write_text(json.dumps({'cleanup':{'processes':0,'profiles':0},'storeCapture':{'verified':True,'version':'old','sourceFiles':{},'screenshots':[]}}))
 problems,shots=check(root,source_manifest,root/'unused.zip')
 assert problems and 'version' in problems[0] and not shots
 shutil.copytree('extension',root/'extension')
 (root/'scripts').mkdir()
 shutil.copyfile('scripts/package.py',root/'scripts/package.py')
 subprocess.run([sys.executable,root/'scripts/package.py','--fixture-dir',root],check=True)
 package=root/'fixture.zip'
 assert not (root/'artifacts').exists()
 with zipfile.ZipFile(package) as archive:
  manifest=json.loads(archive.read('manifest.json'))
  assert manifest['name']==manifest['action']['default_title']=='Better Fullscreen'
  dev=json.loads((root/'extension/manifest.json').read_text())
  assert dev['name']=='Better Fullscreen Dev'
  assert set(dev['permissions'])-set(manifest['permissions'])=={'scripting'}
  assert 'management' not in dev['permissions']
  assert 'key' in dev and 'key' not in manifest
  assert 'externally_connectable' in dev and 'externally_connectable' not in manifest
  assert manifest['background']['service_worker']=='background.js'
  assert dev['background']['service_worker'] not in archive.namelist()
  for name in ['background.js','bridge.js','page.js']:
   assert b'const BUILD = "release";' in archive.read(name)
  hashes={name:hashlib.sha256(archive.read(name)).hexdigest() for name in archive.namelist()}
 record={'cleanup':{'processes':0,'profiles':0},'storeCapture':{'verified':True,'version':manifest['version'],'sourceFiles':hashes,'screenshots':[]}}
 (folder/'capture.json').write_text(json.dumps(record))
 problems,_=check(root,manifest,package)
 assert 'One to five screenshots' in problems[0]
 hashes['page.js']=hashlib.sha256((root/'extension/page.js').read_bytes()).hexdigest()
 (folder/'capture.json').write_text(json.dumps(record))
 problems,_=check(root,manifest,package)
 assert 'Screenshot package source changed: page.js' in problems[0]
`],{encoding:"utf8"});
  assert.equal(result.status,0,result.stderr||result.stdout);
});
