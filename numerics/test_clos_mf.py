import unittest
import numpy as np
from clos_ed import evolve
from clos_mf import evolve_mf


class TestClosMF(unittest.TestCase):
    def test_exact_matches_dense(self):
        for N, nc in [(1, 6), (2, 5), (3, 4)]:
            with self.subTest(N=N, nc=nc):
                args = (N, nc, np.linspace(1, 1.7, N), 0.35, 0.7, 0.4,
                        0.8, np.linspace(0, 0.7, 10))
                weights = np.linspace(0.7, 1.1, N)
                expected, retained = evolve(*args, weights=weights)
                actual, r, se = evolve_mf(*args, weights=weights, exact=True,
                                          return_stderr=True)
                np.testing.assert_allclose(actual, expected, atol=1e-8, rtol=0)
                self.assertEqual(r, retained)
                np.testing.assert_array_equal(se, 0)

    def test_sampling_and_times(self):
        times = np.array([0.3, 0, -0.2, 0.3])
        args = (2, 3, [1, 1.4], 0, 0.7, 0.4, 0.3, times)
        # eta=0: every thermal phase sample has the same spin dynamics.
        expected, _ = evolve(*args)
        actual, _, se = evolve_mf(*args, R=4, seed=123, return_stderr=True)
        np.testing.assert_allclose(actual, expected, atol=1e-10, rtol=0)
        np.testing.assert_allclose(se, 0, atol=1e-12)

    def test_cutoff_and_seed(self):
        args = (1, 6, [1], 0.4, 0.7, 0.3, 0.02, [0, 0.2])
        expected, _ = evolve(*args)
        actual, _ = evolve_mf(*args, exact=True, cutoff=0)
        np.testing.assert_allclose(actual, expected, atol=1e-10, rtol=0)
        a = evolve_mf(*args, R=4, seed=7, return_stderr=True)
        b = evolve_mf(*args, R=4, seed=7, return_stderr=True)
        np.testing.assert_array_equal(a[0], b[0])
        np.testing.assert_array_equal(a[2], b[2])


if __name__ == "__main__":
    unittest.main()
