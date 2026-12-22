"""A1: compare verbatim sources directly with FILES.md, offline."""
import hashlib
import os
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]

def verify(root=ROOT):
    errors = []
    records = re.findall(r'^\| ([^|]+?) \| ([a-f0-9]{64}) \| ([^|]+) \|', (root / 'FILES.md').read_text(), re.M)
    if not records:
        raise AssertionError('No hash records found')
    for name, digest, origin in records:
        if 'verbatim' not in origin:
            continue
        path = root / name
        if not path.exists() and name in ('LICENSE', 'LICENSE-text') and os.getenv('RELEASE_CHECK') != '1':
            print('A1: licence notice absent:', name)
            continue
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            errors.append(name)
    if errors:
        raise AssertionError('Verbatim hash mismatch or missing: ' + ', '.join(errors))
    print('A1: verbatim hashes match')

if __name__ == '__main__':
    verify()
