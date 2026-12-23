"""Verify the shipped table against the source values and a generalized eigensolve."""
import json
from pathlib import Path
import sys
import unittest

import numpy as np
from numpy.testing import assert_allclose
from scipy.linalg import eigh

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'numerics'))
sys.path.insert(0, str(ROOT / 'tools'))
from chain import modes
from generate_axial import generate

CHAINS = json.loads((ROOT / 'page/axial.json').read_text())
# Table III, arXiv:1509.07712v2. Ordinary frequencies in MHz.
F1 = [.724, .707, .707, .708, .709]
DRIVE = [.73, .95, 1.28, 1.37, 1.58]
NBAR = [[.8], [.3, 1.], [.6, 1.1, .9], [.7, 1., 1., 1.], [.2, 1., 1.1, .7, 2.3]]
# bench/methods/results/n{4,5}.json at uwarring82/clos-prl-2016-sandbox
# 099835436740b133afcdbc36ff093828436f3f5c.
SANDBOX = {
    4: dict(drive=1.37,
            omega=[0.7079999999999994, 1.226291971758839, 1.7065498560049672, 2.1600789058742187],
            eta=[0.26999999999999996, 0.27663055115615964, 0.17390853751384344, 0.06591494220213828]),
    5: dict(drive=1.58,
            omega=[0.709000000000001, 1.2280240226397632, 1.7101009671289167,
                   2.1658938509645336, 2.6026034364619366],
            eta=[0.2414953415699776, 0.26240760778600103, 0.1869427174925901,
                 0.09319938443335742, 0.029464257873690353]),
}


class AxialModes(unittest.TestCase):
    def test_preset_consistency(self):
        self.assertEqual([c['N'] for c in CHAINS], [1, 2, 3, 4, 5])
        for r in CHAINS:
            n, c = r['N'], r['equal']
            with self.subTest(ions=n):
                for record in [r, c]:
                    self.assertEqual(record['drive'], DRIVE[n-1])
                    self.assertEqual(record['nbar'], NBAR[n-1])
                    self.assertAlmostEqual(record['omega'][0], F1[n-1], places=12)
                if n <= 3:
                    ref = json.loads((ROOT / f'explorer/preset{n}.json').read_text())['config']
                else:
                    ref = SANDBOX[n]
                for key in ('drive', 'omega', 'eta'):
                    self.assertEqual(c[key], ref[key])
                ratios, amplitudes = modes(n)
                assert_allclose(c['omega'], ratios * c['omega'][0], atol=1e-8, rtol=0)
                assert_allclose(np.array(c['vectors'])[:, 0], amplitudes, atol=1e-8, rtol=0)
                assert_allclose(c['eta'], 0.54 * amplitudes / np.sqrt(ratios), atol=1e-8, rtol=0)

    def test_equilibrium_and_normal_modes(self):
        for r in CHAINS:
            n = r['N']
            for equal in (False, True):
                c = r['equal'] if equal else r
                with self.subTest(ions=n, equal=equal):
                    x = np.array(c['positions'])
                    v = np.array(c['vectors'])
                    b = np.array(c['massWeightedVectors'])
                    self.assertEqual(x.shape, (n,))
                    self.assertEqual(v.shape, (n, n))
                    self.assertTrue(np.all(np.diff(x) > 0))
                    self.assertTrue(np.all(v[:, 0] > 0))
                    assert_allclose(x, -x[::-1], atol=1e-12, rtol=0)
                    dx = x[:, None] - x[None, :]
                    distances = np.abs(dx)
                    np.fill_diagonal(distances, np.inf)
                    coupling = distances ** -3
                    assert_allclose(x, (dx * coupling).sum(axis=1), atol=1e-12, rtol=0)
                    hessian = np.eye(n) + 2 * (np.diag(coupling.sum(axis=1)) - coupling)

                    # Instead of solving in mass-weighted coordinates, solve
                    # directly for displacement eigenvectors orthonormal in M.
                    m = np.array([24.9852884043] + [24.9852884043 if equal else 25.9820443963]*(n-1))
                    assert_allclose(c['masses'], m, rtol=0, atol=1e-12)
                    vals, u = eigh(hessian, np.diag(m))
                    u *= np.sign(u[0])
                    assert_allclose(u.T * np.sqrt(m), b, rtol=0, atol=1e-12)
                    assert_allclose(b @ b.T, np.eye(n), rtol=0, atol=1e-12)
                    assert_allclose((u/np.linalg.norm(u, axis=0)).T, v, rtol=0, atol=1e-12)
                    if n > 1:
                        self.assertEqual(bool(np.ptp(v[0]) < 1e-12), equal)

                    # Check actual spatial scale and absolute frequencies.
                    stiffness = 1.602176634e-19**2 / (4*np.pi*8.8541878188e-12 * (1e-6*c['lengthUm'])**3)
                    freq_hz = np.sqrt(stiffness*vals/1.66053906892e-27)/(2*np.pi)
                    assert_allclose(freq_hz/1e6, c['omega'], rtol=0, atol=1e-8 if equal else 1e-12)

                    # Optical recoil check from a direct difference of k vectors.
                    k = 2*np.pi/279.61e-9
                    rr = k*np.array([1., 1.])/np.sqrt(2)
                    br = k*np.array([-1., 1.])/np.sqrt(2)
                    hbar = 6.62607015e-34/(2*np.pi)
                    eta = (rr-br)[0] * u[0] * np.sqrt(hbar/(4*np.pi*freq_hz*1.66053906892e-27))
                    assert_allclose(r['equalOpticalEta'] if equal else c['eta'], eta, atol=1e-12, rtol=0)

    def test_regeneration(self):
        # Linear algebra library versions may differ in the last few digits.
        def compare(record, generated):
            self.assertEqual(record.keys(), generated.keys())
            for key, value in generated.items():
                if isinstance(value, dict):
                    compare(record[key], value)
                else:
                    assert_allclose(record[key], value, atol=1e-12, rtol=0)
        data = generate()
        self.assertEqual(len(data), len(CHAINS))
        for c, fresh in zip(CHAINS, data):
            compare(c, fresh)

    def test_two_ion_analytic_frequencies(self):
        # K = [[2,-1],[-1,2]] in common spring units.
        r = CHAINS[1]
        m, M = r['masses']
        root = np.sqrt(m*m + M*M - m*M)
        self.assertAlmostEqual(r['omega'][1]/r['omega'][0], np.sqrt((M+m+root)/(M+m-root)), places=12)
        # One ion has no isotope correction relative to equal optical recoil.
        self.assertEqual(CHAINS[0]['eta'], CHAINS[0]['equalOpticalEta'])
        for c in CHAINS[1:]:
            self.assertGreater(np.max(np.abs(np.array(c['eta'])-c['equalOpticalEta'])), .005)
