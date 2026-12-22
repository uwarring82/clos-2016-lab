"""Run-record schema checks using only the Python standard library."""
import copy
import json
from pathlib import Path
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from validate_record import validate


class RecordTests(unittest.TestCase):
    def test_record_and_negative_controls(self):
        schema = json.loads((ROOT / 'schema/run-record.json').read_text())
        config = dict(N=1, nc=3, omega=[.7], eta=[.2], drive=.3,
                      stages=[dict(det=0, duration=.1)] * 3,
                      spin=dict(theta=0, phi=0), modes=[dict(type='fock', n=2)], samples=4)
        result = json.loads(subprocess.check_output(['node', 'tests/bridge.js'],
                           input=json.dumps(config).encode(), cwd=ROOT))
        record = dict(config=config, result=result, engineVersion='sha256:' + '0'*64,
                      resultSha256='0'*64)
        validate(record, schema)
        self.assertIsNone(result['flags']['sx']['diff'])
        self.assertEqual(result['flags']['sx']['reason'], 'not checked')
        for path, value in [(('config', 'N'), 4), (('result', 'sx'), ['bad']),
                            (('result', 'pure'), 1), (('resultSha256',), 'bad'),
                            (('result', 'flags', 'sx', 'level'), 'blue')]:
            broken = copy.deepcopy(record)
            target = broken
            for key in path[:-1]:
                target = target[key]
            target[path[-1]] = value
            with self.subTest(path=path), self.assertRaises(ValueError):
                validate(broken, schema)
        for key in record:
            broken = dict(record)
            del broken[key]
            with self.subTest(missing=key), self.assertRaises(ValueError):
                validate(broken, schema)
