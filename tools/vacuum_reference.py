"""Recheck review #1 in the original spin basis. Optional, CPU intensive.

The v0.2.0 data use the equal-mass, rounded-recoil model. The step size
below controls the sampling of expm_multiply, not a split propagator.
Run with OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1.
"""
import argparse
import json
from pathlib import Path
import numpy as np
from scipy.linalg import expm
from scipy.sparse.linalg import LinearOperator, expm_multiply

ROOT = Path(__file__).resolve().parents[1]


def reference(p, nc, periods, cropped=True):
    n, q, drive = p['N'], nc + 1, p['drive']
    m = q + 60 if cropped else q
    a = np.diag(np.sqrt(np.arange(1, m)), 1)
    ds = [expm(1j * eta * (a + a.T))[:q, :q] for eta in p['eta']]
    dg = [d.conj().T for d in ds]
    dim = q ** n
    energy = np.array(p['omega']) @ np.indices((q,) * n).reshape(n, dim)

    def displacement(v, ops):
        # Each successive contraction moves the leading axis to the end.
        y = v.reshape((q,) * n)
        for op in ops:
            y = np.tensordot(y, op.T, axes=(0, 0))
        return y.ravel()

    state = np.zeros(2 * dim, complex)
    state[0] = 1
    trace = [1.]
    per_stage = 2 if periods == 3 else 13
    tau = -2j * np.pi * periods / (3 * drive * per_stage)
    for det in [0., .7, -.7]:
        def apply(v):
            u, w = v.reshape(2, dim)
            return np.concatenate(((energy + det / 2) * u + drive / 2 * displacement(w, ds),
                                   (energy - det / 2) * w + drive / 2 * displacement(u, dg)))
        h = LinearOperator((2 * dim, 2 * dim), matvec=apply, rmatvec=apply, dtype=complex)
        for _ in range(per_stage):
            state = expm_multiply(tau * h, state, traceA=tau * 2 * energy.sum())
            trace.append(float(2 * np.vdot(state[:dim], state[:dim]).real - 1))
            assert abs(np.linalg.norm(state) - 1) < 1e-10
    return trace if periods == 3 else trace[::3]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--mixed', action='store_true', help='Use the new isotope-dependent frequencies and couplings')
    parser.add_argument('--box', action='store_true', help='Exponentiate the truncated oscillator coordinate')
    parser.add_argument('--cutoff', type=int, help='Override the reference cutoff for a convergence check')
    args = parser.parse_args()
    chains = json.loads((ROOT / 'page/axial.json').read_text())
    for periods in (3, 13):
        for chain, default in zip(chains[3:], (12, 9) if periods == 3 else (10, 8)):
            params = chain if args.mixed else chain.get('equal', chain)
            nc = args.cutoff or default
            print(json.dumps(dict(ions=chain['N'], nc=nc, periods=periods, mixed=args.mixed,
                                  cropped=not args.box, sz=reference(params, nc, periods, not args.box))), flush=True)
