"""Randomized, warm CPU decode-to-category timings across held-out categories."""
from pathlib import Path
import json,random,statistics,platform,subprocess
from infer import WasteClassifier
ROOT=Path(__file__).resolve().parents[1]
model=WasteClassifier();p=json.loads((ROOT/'results/predictions.json').read_text());random.Random(1378).shuffle(p)
for item in p[:5]:model.predict(ROOT/'data'/item['path'])
samples=[{'path':x['path'],'true':x['true'],**model.predict(ROOT/'data'/x['path'])} for x in p[5:55]]
ms=sorted(s['elapsed_ms'] for s in samples)
import numpy as np
try:cpu=subprocess.check_output(['sysctl','-n','machdep.cpu.brand_string'],text=True).strip()
except (OSError,subprocess.CalledProcessError):cpu=platform.machine()
report={'n':len(samples),'warmups':5,'seed':1378,'device':'CPU','cpu':cpu,'threads':4,'median_ms':float(np.median(ms)),'p95_ms':float(np.percentile(ms,95)),'max_ms':max(ms),'scope':'JPEG decode, EXIF orientation, RGB conversion, pretrained resize/crop/normalization, backbone, head, top-three output. Excludes model load, process start, browser and HTTP overhead.','samples':samples}
(ROOT/'results/app_latency.json').write_text(json.dumps(report,indent=2)+'\n');print({k:v for k,v in report.items() if k!='samples'})
