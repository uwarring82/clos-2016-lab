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


def run(config):
    return json.loads(subprocess.check_output(['node', 'tests/bridge.js'],
                      input=json.dumps(config).encode(), cwd=ROOT))


class RecordTests(unittest.TestCase):
    def test_record_and_negative_controls(self):
        schema = json.loads((ROOT / 'schema/run-record.json').read_text())
        config = dict(N=1, nc=3, omega=[.7], eta=[.2], drive=.3,
                      stages=[dict(det=d, duration=.1) for d in (0, .7, -.7)],
                      spin=dict(theta=0, phi=0), modes=[dict(type='fock', n=2)], samples=4)
        result = run(config)
        record = dict(config=config, result=result, engineVersion='sha256:' + '0'*64,
                      resultSha256='0'*64)
        validate(record, schema)
        spectra = result['spectra']
        self.assertEqual(len(spectra), 3)
        for sample in spectra:
            self.assertEqual(len(sample['energy']), 2 * (config['nc'] + 1)**config['N'])
            self.assertEqual(len(sample['energy']), len(sample['weight']))
            self.assertAlmostEqual(sum(sample['weight']), 1)
            self.assertEqual(len(sample['frequency']), len(sample['power']))
            self.assertGreater(len(sample['power']), 0)
            self.assertGreater(sample['deltaInfinity'], 0)
            self.assertGreater(sample['deltaWindow'], 0)
            self.assertAlmostEqual(sample['dEff'], sample['dMix'])
        # Version 0.2.0 included line arrays without the four summary metrics.
        original = copy.deepcopy(record)
        for sample in original['result']['spectra']:
            for key in ('deltaInfinity', 'deltaWindow', 'dEff', 'dMix', 'microcanonical', 'meanInfinity', 'meanWindow'):
                del sample[key]
        validate(original, schema)
        # Older records omit the entire comparison. Constant spin traces have
        # no nonzero-frequency lines, but still have populated energy levels.
        legacy = copy.deepcopy(record)
        del legacy['result']['spectra']
        validate(legacy, schema)
        constant = copy.deepcopy(record)
        constant['config']['drive'] = 0
        constant['result'] = run(constant['config'])
        validate(constant, schema)
        for sample in constant['result']['spectra']:
            self.assertEqual(sample['frequency'], [])
            self.assertEqual(sample['power'], [])
            self.assertEqual(sample['deltaInfinity'], 0)
            self.assertIsNone(sample['deltaWindow'])
        self.assertIsNone(constant['result']['spectra'][0]['dEff'])
        self.assertIsNone(constant['result']['spectra'][0]['dMix'])
        self.assertIsNone(result['flags']['sx']['diff'])
        self.assertEqual(result['flags']['sx']['reason'], 'not checked')
        for path, value in [(('config', 'N'), 4), (('result', 'sx'), ['bad']),
                            (('result', 'pure'), 1), (('resultSha256',), 'bad'),
                            (('result', 'flags', 'sx', 'level'), 'blue'),
                            (('result', 'spectra'), spectra[:2]),
                            (('result', 'spectra'), spectra + spectra[:1]),
                            (('result', 'spectra', 0, 'energy'), []),
                            (('result', 'spectra', 0, 'energy', 0), 'bad'),
                            (('result', 'spectra', 0, 'weight'), []),
                            (('result', 'spectra', 0, 'weight', 0), -.01),
                            (('result', 'spectra', 1, 'weight', 0), 1.01),
                            (('result', 'spectra', 1, 'frequency', 0), 0),
                            (('result', 'spectra', 2, 'power', 0), -.01),
                            (('result', 'spectra', 1, 'deltaInfinity'), None),
                            (('result', 'spectra', 1, 'deltaInfinity'), -.01),
                            (('result', 'spectra', 1, 'deltaWindow'), -.01),
                            (('result', 'spectra', 1, 'microcanonical'), 'bad'),
                            (('result', 'spectra', 1, 'meanInfinity'), 'bad'),
                            (('result', 'spectra', 1, 'meanWindow'), 'bad'),
                            (('result', 'spectra', 1, 'dEff'), 0),
                            (('result', 'spectra', 1, 'dMix'), 'bad'),
                            (('result', 'spectra', 2, 'extra'), 0)]:
            broken = copy.deepcopy(record)
            target = broken
            for key in path[:-1]:
                target = target[key]
            target[path[-1]] = value
            with self.subTest(path=path), self.assertRaises(ValueError):
                validate(broken, schema)
        for key in ('energy', 'weight', 'frequency', 'power'):
            broken = copy.deepcopy(record)
            del broken['result']['spectra'][0][key]
            with self.subTest(missing=key), self.assertRaises(ValueError):
                validate(broken, schema)
        for key in record:
            broken = dict(record)
            del broken[key]
            with self.subTest(missing=key), self.assertRaises(ValueError):
                validate(broken, schema)

    def test_release_and_mass_model(self):
        schema = json.loads((ROOT / 'schema/run-record.json').read_text())
        config = dict(N=2, nc=3, omega=[.707, 1.225], eta=[.38, .29], drive=.95,
                      stages=[dict(det=d, duration=.1) for d in (0, .7, -.7)],
                      spin=dict(theta=0, phi=0), modes=[dict(type='thermal', nbar=.3)]*2, samples=4,
                      massModel='mixed', masses=[24.985, 25.982])
        record = dict(config=config, result=run(config), engineVersion='sha256:' + '0'*64,
                      resultSha256='0'*64,
                      release=dict(version='0.3.0', builtUtc='2026-12-23T12:58:00Z'))
        validate(record, schema)
        for model in ('equal', 'legacy'):
            validate({**record, 'config': dict(config, massModel=model, masses=[24.985]*2)}, schema)
        for key, value in [('massModel', 'unknown'), ('masses', []), ('masses', [25]),
                           ('masses', [25, 26, 26]), ('masses', [25, 0]), ('masses', ['25', 26])]:
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                validate({**record, 'config': {**config, key: value}}, schema)
        validate({**record, 'release': dict(record['release'], version='0.4.0-rc.1')}, schema)
        for key, value in [('version', '0.3'), ('version', '0.4.0-rc'), ('version', '0.4.0-rc.0'),
                           ('version', '0.4.0-rc.1x'), ('builtUtc', '2026-12-23'),
                           ('builtUtc', '2026-12-23T25:58:00Z'), ('extra', 1)]:
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                validate({**record, 'release': {**record['release'], key: value}}, schema)
        for key in ('version', 'builtUtc'):
            broken = copy.deepcopy(record)
            del broken['release'][key]
            with self.subTest(missing=key), self.assertRaises(ValueError):
                validate(broken, schema)

    def test_spin_site(self):
        schema = json.loads((ROOT / 'schema/run-record.json').read_text())
        chains = json.loads((ROOT / 'page/axial.json').read_text())
        for n in (1, 2, 3):
            root = chains[n-1]
            for site, p in enumerate([root, *root['inner']]):
                config = dict(N=n, nc=2, spinSite=site, massModel='mixed', masses=p['masses'],
                              omega=p['omega'], eta=p['eta'], drive=p['drive'],
                              stages=[dict(det=d, duration=.1) for d in (0, .7, -.7)],
                              spin=dict(theta=0, phi=0), samples=4,
                              modes=[dict(type='thermal', nbar=x) for x in p['nbar']])
                record = dict(config=config, result=run(config), engineVersion='sha256:' + '0'*64,
                              resultSha256='0'*64)
                validate(record, schema)
                for bad in (-1, 0.5, '0', None, False, (n+1)//2, n):
                    with self.subTest(ions=n, site=bad), self.assertRaises(ValueError):
                        validate({**record, 'config': dict(config, spinSite=bad)}, schema)
