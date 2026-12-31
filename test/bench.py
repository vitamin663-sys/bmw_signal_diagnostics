"""Build only inside a disposable copy with a nonfunctional SDK, never a release."""
import os, sys, tempfile, shutil, subprocess, json
from pathlib import Path
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as d:
    dest=Path(d)
    for name in ['apps','kit','tools']:
        shutil.copytree(root/name,dest/name)
    for name in ['LICENSE','NOTICE']:
        shutil.copy(root/name,dest)
    sdk=dest/'oap-sdk'
    sdk.mkdir()
    (sdk/'index.js').write_text("throw Error('bench only');")
    (sdk/'package.json').write_text('{"name":"oap-sdk","version":"0.0.0","main":"index.js"}')
    subprocess.check_call([sys.executable,'tools/build_app.py','signal_diag'],cwd=d)
    js=dest/'dist/signal_diag/source/javascript'
    spec=json.loads((js/'kit/app-spec.json').read_text(encoding='utf8'))
    assert 'de.bmw.body.Light' in spec['diagnostics']['proxies']
    assert (js/'kit/intake.js').exists()
    subprocess.check_call(['node',str(root/'test/smoke.js'),str(js)],cwd=d)
