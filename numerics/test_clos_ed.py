import time
import unittest

import numpy as np

from clos_ed import evolve, hamiltonian


class TestClosED(unittest.TestCase):
    def test_zero_eta_rabi(self):
        t = np.linspace(0, 4, 51)
        Om, wz = 0.7, 0.4
        rabi = np.hypot(wz, Om)
        expected = (wz**2 + Om**2 * np.cos(2 * np.pi * rabi * t)) / rabi**2
        actual, _ = evolve(1, 5, [1.1], 0, Om, wz, 0.4, t)
        np.testing.assert_allclose(actual, expected, atol=2e-12, rtol=0)

    def test_hermiticity(self):
        H = hamiltonian(2, 3, [1.1, 1.7], 0.35, 0.7, 0.4)
        self.assertEqual(H.shape, (32, 32))
        np.testing.assert_allclose(H, H.conj().T, atol=1e-14, rtol=0)

    def test_bounds_and_thermal_trace(self):
        nc = 3
        means = np.array([0.3, 0.7])
        sz, retained = evolve(
            2, nc, [1.1, 1.7], 0.35, 0.7, 0.4, means, np.linspace(0, 5, 81)
        )
        expected = np.prod(1 - (means / (1 + means)) ** (nc + 1))
        self.assertAlmostEqual(retained, expected, places=14)
        self.assertAlmostEqual(sz[0], 1.0, places=12)
        self.assertTrue(np.all(np.abs(sz) <= 1 + 2e-12))

    def test_cutoff_convergence(self):
        t = np.linspace(0, 3, 61)

        def run(nc):
            return evolve(1, nc, [1.1], 0.35, 0.7, 0.4, 0.25, t)[0]

        coarse, fine, reference = (run(nc) for nc in (2, 8, 12))
        fine_error = np.max(np.abs(fine - reference))
        self.assertLess(fine_error, np.max(np.abs(coarse - reference)))
        self.assertLess(fine_error, 1e-5)

    def test_runtime_n3_nc6(self):
        start = time.perf_counter()
        sz, _ = evolve(
            3, 6, [1.0, 1.3, 1.8], 0.3, 0.7, 0.4, 0.2, np.linspace(0, 2, 21)
        )
        elapsed = time.perf_counter() - start
        # Report wall time rather than enforce a machine-dependent threshold.
        print(f"\nN=3, nc=6 (d=686), 21 times: {elapsed:.3f} s")
        self.assertEqual(sz.shape, (21,))
        self.assertTrue(np.all(np.abs(sz) <= 1 + 2e-12))


if __name__ == "__main__":
    unittest.main()
