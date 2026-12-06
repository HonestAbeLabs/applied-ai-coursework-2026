"""Check leakage, recorded metrics, checkpoint inference and real HTTP round trip."""
from pathlib import Path
import csv, io, json, sys, threading, urllib.request, urllib.error
import numpy as np
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'src'))
from infer import WasteClassifier
from app import create_server
m=json.loads((ROOT/'results/metrics.json').read_text());a=json.loads((ROOT/'results/data_audit.json').read_text());p=json.loads((ROOT/'results/predictions.json').read_text())
rows=list(csv.DictReader((ROOT/'results/split_manifest.csv').open()))
assert len({r['sha256_pixels'] for r in rows})==len(rows)
excluded={f['path'] for g in a['conflicts'] for f in g['files']}
assert not excluded & {r['path'] for r in rows}
assert len(rows)+a['conflicting_files_excluded']+a['same_label_duplicates_excluded']==a['raw_images']
assert {r['path'] for r in rows if r['split']=='test'}=={r['path'] for r in p}
assert abs(np.mean([x['correct'] for x in p])-m['test_accuracy'])<1e-6
cm=np.array(m['confusion_matrix']); assert cm.sum()==len(p)
model=WasteClassifier(); checked=[]
for category in m['classes']:
    example=next(x for x in p if x['true']==category)
    out=model.predict(ROOT/'data'/example['path'])
    assert out['category']==example['predicted'];assert abs(out['model_score']-example['confidence'])<.0001
    checked.append({'path':example['path'],'prediction':out})
try:model.predict(io.BytesIO(b'not an image'));raise AssertionError('Invalid image accepted')
except OSError:pass
server=create_server(0);t=threading.Thread(target=server.serve_forever,daemon=True);t.start()
base=f'http://127.0.0.1:{server.server_port}'
try:
    assert urllib.request.urlopen(base).status==200
    assert json.load(urllib.request.urlopen(base+'/health'))['status']=='ready'
    raw=(ROOT/'data'/p[0]['path']).read_bytes()
    req=urllib.request.Request(base+'/predict',data=raw,headers={'Content-Type':'image/jpeg'})
    assert json.load(urllib.request.urlopen(req))['category']==p[0]['predicted']
    try:urllib.request.urlopen(urllib.request.Request(base+'/predict',data=b'bad'));raise AssertionError('Bad request accepted')
    except urllib.error.HTTPError as e:assert e.code==400
finally:server.shutdown();server.server_close()
report={'status':'passed','checks':['Unique exact pixel hashes across all splits','Every conflicting group excluded','Audit counts reconcile','Test manifest matches predictions','Accuracy recomputed','Checkpoint matches six category examples','Invalid image rejected','HTTP page and health','HTTP image inference','HTTP invalid image returns 400'],'examples':checked}
(ROOT/'results/verification.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
