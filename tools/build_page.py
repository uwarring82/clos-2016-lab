#!/usr/bin/env python3
"""Deterministic, offline single-file assembly; no numerical implementation."""
import argparse
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MARKER = 'STUB-ENGINE-MUST-NOT-SHIP'

def build(allow_stub=False):
    paths = ['page/index.html', 'page/style.css', 'page/app.js',
             'explorer/eigen.js', 'explorer/hermitian.js', 'lab/engine.js', 'page/worker.js']
    inputs = {p: (ROOT / p).read_text() for p in paths}
    presets = [(ROOT / f'explorer/preset{i}.json').read_text() for i in (1, 2, 3)]
    stub = any(MARKER in s for s in [*inputs.values(), *presets])
    if stub and not allow_stub:
        raise ValueError(f'{MARKER}: refusing to build; development only: --allow-stub')
    worker = '\n;\n'.join(inputs[p] for p in paths[3:])
    bundle = dict(worker=worker, presets=[json.loads(s)['config'] for s in presets],
                  engineVersion='sha256:' + hashlib.sha256(inputs['lab/engine.js'].encode()).hexdigest(), stub=stub)
    encoded = json.dumps(bundle, ensure_ascii=True, separators=(',', ':')).replace('<', '\\u003c')
    return (inputs['page/index.html'].replace('/* PAGE_CSS */', inputs['page/style.css'])
            .replace('/* PAGE_BUNDLE */', encoded).replace('/* PAGE_JS */', inputs['page/app.js'])).encode()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--allow-stub', action='store_true')
    parser.add_argument('--check', action='store_true', help='Compare without writing')
    args = parser.parse_args()
    try:
        data = build(args.allow_stub)
    except ValueError as error:
        parser.exit(1, str(error) + '\n')
    target = ROOT / 'docs/index.html'
    if args.check:
        if not target.exists() or target.read_bytes() != data or not (ROOT / 'docs/.nojekyll').is_file():
            parser.exit(1, 'Built artifact differs from sources or .nojekyll is missing\n')
        print('C10: artifact matches current sources byte for byte')
    else:
        target.parent.mkdir(exist_ok=True)
        target.write_bytes(data)
        (target.parent / '.nojekyll').write_bytes(b'')
        print('Built docs/index.html' + (' (development stub)' if bundle_stub(data) else ''))

def bundle_stub(data):
    return MARKER.encode() in data

if __name__ == '__main__':
    main()
