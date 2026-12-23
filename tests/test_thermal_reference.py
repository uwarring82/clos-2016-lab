"""Independent complex-basis NumPy reference at a small cutoff; no SciPy needed."""
import json
from pathlib import Path
import subprocess
import unittest

try:
    import numpy as np
except ImportError:
    np = None

ROOT = Path(__file__).resolve().parents[1]


@unittest.skipIf(np is None, 'NumPy is not installed')
class ThermalReference(unittest.TestCase):
    def test_prepared_state_averages(self):
        q = 4
        for eta in [0., .43]:
            for coherent in [False, True]:
                c = dict(N=1, nc=q-1, drive=.73, omega=[.724], eta=[eta],
                         spin=dict(theta=1.1, phi=.6), samples=4,
                         modes=[dict(type='coherent', abs=.7, arg=.3) if coherent
                                else dict(type='thermal', nbar=.8)],
                         stages=[dict(det=d, duration=.1) for d in [0., .73, -.4]])
                result = json.loads(subprocess.check_output(
                    ['node', 'tests/bridge.js'], input=json.dumps(c).encode(), cwd=ROOT))
                # Exponentiate the position operator in a larger space, then project.
                x = np.diag(np.sqrt(np.arange(1, q+30)), 1)
                w, u = np.linalg.eigh(x+x.T)
                displacement = ((u*np.exp(1j*eta*w)) @ u.T)[:q, :q]
                spin = np.array([np.cos(.55), np.sin(.55)*np.exp(.6j)])
                if coherent:
                    motion = np.ones(q, dtype=complex)
                    for k in range(1, q):
                        motion[k] = motion[k-1]*.7*np.exp(.3j)/np.sqrt(k)
                    motion /= np.linalg.norm(motion)
                    density = np.outer(motion, motion.conj())
                else:
                    p = (.8/1.8)**np.arange(q)
                    density = np.diag(p/p.sum())
                rho = np.kron(np.outer(spin, spin.conj()), density)
                z = np.diag([1]*q+[-1]*q)
                for stage, actual in zip(c['stages'], result['spectra']):
                    h = np.kron(np.eye(2), np.diag(.724*np.arange(q))) + stage['det']/2*z
                    h = h.astype(complex)
                    h[:q, q:] = .73/2*displacement
                    h[q:, :q] = h[:q, q:].conj().T
                    e, v = np.linalg.eigh(h)
                    a, b = v.conj().T @ rho @ v, v.conj().T @ z @ v
                    E = np.trace(rho @ h).real
                    variance = np.trace(rho @ h @ h).real-E**2
                    logp = -4*(e-E)**2/variance
                    p = np.exp(logp-logp.max())
                    thermal = (p*np.diag(b).real).sum()/p.sum()
                    dc = sum((a[i,j]*b[j,i]).real for i in range(2*q)
                             for j in range(2*q) if abs(e[i]-e[j]) <= 1e-10)
                    times = (1+np.arange(97)/8)/.73
                    values = [np.sum(a*b.T*np.exp(-2j*np.pi*(e[:,None]-e)*t)).real for t in times]
                    self.assertAlmostEqual(actual['microcanonical'], thermal, places=10)
                    self.assertAlmostEqual(actual['meanInfinity'], dc, places=10)
                    self.assertAlmostEqual(actual['meanWindow'], np.mean(values), places=10)
                    self.assertAlmostEqual(actual['deltaWindow'], np.std(values, ddof=1), places=10)


if __name__ == '__main__':
    unittest.main()
