"""Verify the offline axial illustration and its connection to the simulations.

Drive (Om), omega and eta come from explorer/preset{1,2,3}.json and the
parameters in bench/methods/results/n{4,5}.json at uwarring82/clos-prl-2016-sandbox
revision 099835436740b133afcdbc36ff093828436f3f5c. No network access is needed.
The positions and signed vectors use the force and Hessian in numerics/chain.py
with fsolve xtol=1e-13, reflection symmetry enforced on the positions and the
first ion's mode amplitude positive. The original preset scalars retain their
source precision, including small differences from the refined equilibrium.
"""
import json
from pathlib import Path
import sys
import unittest

import numpy as np
from numpy.testing import assert_allclose

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'numerics'))
from chain import modes

CHAINS = json.loads((ROOT / 'page/axial.json').read_text())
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
        for c in CHAINS:
            n = c['N']
            with self.subTest(ions=n):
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
        for c in CHAINS:
            n = c['N']
            with self.subTest(ions=n):
                x = np.array(c['positions'])
                v = np.array(c['vectors'])  # one signed mode per row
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
                ratios = np.array(c['omega']) / c['omega'][0]
                assert_allclose(v @ v.T, np.eye(n), atol=1e-12, rtol=0)
                assert_allclose(v[0], 1 / np.sqrt(n), atol=1e-12, rtol=0)
                assert_allclose(v @ hessian, ratios[:, None]**2 * v, atol=1e-8, rtol=0)
                assert_allclose(c['eta'], 0.54 * v[:, 0] / np.sqrt(ratios), atol=1e-8, rtol=0)
