"""Verify file hashes in this published snapshot (Python standard library only)."""
from pathlib import Path
import hashlib
import json

root = Path(__file__).resolve().parent
manifest = json.loads((root / 'FILE_MANIFEST.json').read_text())
failures = []
for item in manifest['files']:
    path = root / item['path']
    if not path.is_file():
        failures.append((item['path'], 'missing'))
    elif hashlib.sha256(path.read_bytes()).hexdigest() != item['sha256']:
        failures.append((item['path'], 'hash differs'))
if failures:
    for name, reason in failures:
        print(f'{reason}: {name}')
    raise SystemExit(1)
print(f"Verified {len(manifest['files'])} files against this snapshot's SHA-256 manifest.")
print('This checks artifact integrity, not model correctness or physical robot operation.')
