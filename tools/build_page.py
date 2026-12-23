#!/usr/bin/env python3
"""Deterministic, offline single-file assembly; no numerical implementation."""
import argparse
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MARKER = 'STUB-ENGINE-MUST-NOT-SHIP'

def build(allow_stub=False):
    scripts = ['page/comparison.js', 'page/views.js', 'page/mps.js', 'page/app.js']
    worker_paths = ['explorer/eigen.js', 'explorer/hermitian.js', 'lab/engine.js',
                    'lab/mps.js', 'lab/vector.js', 'page/worker.js']
    paths = ['page/index.html', 'page/methods.html', 'page/comparison.html', 'bench/thermal/traces.json', 'page/style.css', 'page/axial.json', *scripts, *worker_paths]
    inputs = {p: (ROOT / p).read_text() for p in paths}
    presets = [(ROOT / f'explorer/preset{i}.json').read_text() for i in (1, 2, 3)]
    stub = any(MARKER in s for s in [*inputs.values(), *presets])
    if stub and not allow_stub:
        raise ValueError(f'{MARKER}: refusing to build; development only: --allow-stub')
    worker = '\n;\n'.join(inputs[p] for p in worker_paths)
    app = '\n;\n'.join(inputs[p] for p in scripts)
    release = json.loads((ROOT / 'metadata.json').read_text())['release']
    axial = json.loads(inputs['page/axial.json'])
    def digest(paths):
        source = '\n;\n'.join(inputs[p] for p in paths)
        return 'sha256:' + hashlib.sha256(source.encode()).hexdigest()
    bundle = dict(benchmarks=json.loads(inputs['bench/thermal/traces.json']),
                  worker=worker, axial=axial, release=release,
                  mpsVersion=digest([worker_paths[0], *worker_paths[3:]]),
                  presets=axial[:3],
                  engineVersion=digest(worker_paths[:3]), stub=stub)
    encoded = json.dumps(bundle, ensure_ascii=True, separators=(',', ':')).replace('<', '\\u003c')
    return (inputs['page/index.html'].replace('/* PAGE_CSS */', inputs['page/style.css'])
            .replace('<!-- METHODS -->', inputs['page/methods.html'])
            .replace('<!-- COMPARISON -->', inputs['page/comparison.html'])
            .replace('/* PAGE_VERSION */', release['version'])
            .replace('/* PAGE_UTC */', release['builtUtc'])
            .replace('/* PAGE_DATE */', release['builtUtc'][:16].replace('T', ' ') + ' UTC')
            .replace('/* PAGE_BUNDLE */', encoded).replace('/* PAGE_JS */', app)).encode()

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
