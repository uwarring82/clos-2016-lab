"""Audit the thermal comparisons without rerunning the expensive propagation."""
import copy
import hashlib
import json
import math
from pathlib import Path
from statistics import fmean, stdev
import unittest


ROOT = Path(__file__).resolve().parents[1]
PRESETS = json.loads((ROOT / 'page/axial.json').read_text())
CASES = json.loads((ROOT / 'bench/thermal/traces.json').read_text())

# N, cutoff, detuning (MHz), draws. The last two cases enumerate 7**4 inputs.
# Order also matters for --case in the independent reference generator.
EXPECTED = [(5, 10, 0, 128), (5, 10, 1.58, 96), (4, 10, 0, 384),
            (4, 10, 1.37, 384), (4, 6, 0, 0), (4, 6, 1.37, 0)]

# Computed from the unrounded independent runs, before packaging the curves.
# Each row gives (mean, sample deviation) for reference, bond 12 and bond 16.
WINDOWS = [
    ( .0005114902, .1245005726, -.0004661956, .1375234021,  .0001456032, .1350176683),
    (-.2075793467, .1235244881, -.2079471250, .1381397026, -.2120826188, .1330525580),
    (-.0002904795, .1287790978, -.0013545245, .1484292167, -.0010646883, .1432877904),
    (-.1951534010, .0820850513, -.1949688830, .0909852206, -.1980241287, .0899240633),
    (-.0000355449, .1322962636, -.0013090631, .1496533544, -.0014807830, .1416888262),
    (-.1871371915, .0843528542, -.1916097598, .0945586150, -.1908259689, .0919768266),
]
# Peak |12 - reference|, |16 - reference| and |12 - 16| across all 625 times.
# A sampled reference adds Monte Carlo noise to the first two differences.
PEAKS = [
    (.0638064175, .0550644283, .0265017402),
    (.0668727696, .0624008400, .0422751119),
    (.0883277528, .0622014522, .0380956868),
    (.0624614343, .0501442813, .0433076982),
    (.1016557249, .0722793678, .0428884695),
    (.0856042878, .0467637696, .0577501137),
]


def digest(reference):
    raw = json.dumps(reference, sort_keys=True, separators=(',', ':'), allow_nan=False)
    return hashlib.sha256(raw.encode('utf-8')).hexdigest()


class ThermalBenchmarks(unittest.TestCase):
    def test_cases_match_input_presets(self):
        self.assertEqual(len(CASES), len(EXPECTED))
        for case, (n, nc, det, draws) in zip(CASES, EXPECTED):
            with self.subTest(ions=n, cutoff=nc, detuning=det):
                self.assertEqual(set(case), {'reference', 'referenceHash', 'bond12', 'bond16'})
                ref, preset = case['reference'], PRESETS[n-1]
                expected = {key: preset[key] for key in
                            ('N', 'spinSite', 'drive', 'masses', 'omega', 'eta', 'nbar')}
                self.assertEqual((expected['N'], expected['spinSite']), (n, 0))
                self.assertIn(det, (0, preset['drive']))
                expected.update(nc=nc, det=det, periods=13, stepsPerPeriod=48, draws=draws,
                                method='random-phase' if draws else 'enumeration',
                                seed=20261223 if draws else None)
                self.assertEqual(set(ref), set(expected) | {'sz', 'se', 'sdSE'})
                self.assertEqual({key: ref[key] for key in expected}, expected)

    def test_reference_hash_and_tamper_detection(self):
        for case in CASES:
            reference = case['reference']
            self.assertEqual(digest(reference), case['referenceHash'])
            for key in ('sz', 'eta', 'nbar'):
                modified = copy.deepcopy(reference)
                modified[key][-1] += 1e-8
                self.assertNotEqual(digest(modified), case['referenceHash'])
            if reference['se'] is not None:
                modified = copy.deepcopy(reference)
                modified['se'][1] += 1e-8
                self.assertNotEqual(digest(modified), case['referenceHash'])

    def test_spin_and_sampling_errors(self):
        for case in CASES:
            ref = case['reference']
            count = ref['periods'] * ref['stepsPerPeriod'] + 1
            self.assertEqual(count, 625)
            for curve in (ref['sz'], case['bond12'], case['bond16']):
                self.assertEqual(len(curve), count)
                self.assertEqual(curve[0], 1)
                self.assertTrue(all(type(z) in (float, int) and math.isfinite(z)
                                    and abs(z) <= 1 for z in curve))
            if ref['method'] == 'enumeration':
                self.assertIsNone(ref['se'])
                self.assertIsNone(ref['sdSE'])
            else:
                self.assertEqual(len(ref['se']), count)
                self.assertEqual(ref['se'][0], 0)
                self.assertTrue(all(math.isfinite(x) and x >= 0 for x in ref['se']))
                self.assertTrue(0 < max(ref['se']) < .007)
                self.assertTrue(0 < ref['sdSE'] < .001)

    def test_window_statistics(self):
        self.assertEqual(len(CASES), len(WINDOWS))
        for index, (case, expected) in enumerate(zip(CASES, WINDOWS)):
            with self.subTest(case=index):
                for j, curve in enumerate((case['reference']['sz'], case['bond12'], case['bond16'])):
                    # Every eighth of a period, including both endpoints.
                    window = curve[48:625:6]
                    self.assertEqual(len(window), 97)
                    self.assertAlmostEqual(fmean(window), expected[2*j], delta=2e-9)
                    self.assertAlmostEqual(stdev(window), expected[2*j+1], delta=2e-9)

    def test_peak_differences(self):
        self.assertEqual(len(CASES), len(PEAKS))
        for index, (case, expected) in enumerate(zip(CASES, PEAKS)):
            with self.subTest(case=index):
                z, a, b = case['reference']['sz'], case['bond12'], case['bond16']
                for (left, right), peak in zip([(a,z), (b,z), (a,b)], expected):
                    observed = max(abs(x-y) for x,y in zip(left, right))
                    self.assertAlmostEqual(observed, peak, delta=2e-8)
