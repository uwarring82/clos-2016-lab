"""Matrix-free dynamics; frequency and time units match clos_ed."""
import numpy as np
from scipy.sparse.linalg import LinearOperator, expm_multiply
from clos_ed import _projected_displacement, _thermal_weights


def _generator(N, nc, w, eta1, Om, wz, weights):
    if not isinstance(N, (int, np.integer)) or N < 1:
        raise ValueError("N must be a positive integer")
    if not isinstance(nc, (int, np.integer)) or nc < 0:
        raise ValueError("nc must be a nonnegative integer")
    w = np.asarray(w, dtype=float)
    b = np.ones(N) if weights is None else np.asarray(weights, dtype=float)
    if w.shape != (N,) or not np.all(np.isfinite(w) & (w > 0)):
        raise ValueError("w must contain N finite positive frequencies")
    if b.shape != (N,) or not np.all(np.isfinite(b)):
        raise ValueError("weights must contain N finite amplitudes")
    if not np.all(np.isfinite([eta1, Om, wz])):
        raise ValueError("eta1, Om, wz must be finite")
    q, d = nc + 1, 2 * (nc + 1)**N
    shape = (2,) + (q,) * N
    factors = [_projected_displacement(nc, eta1 * bj * np.sqrt(w[0] / wj))
               for wj, bj in zip(w, b)]

    def product(x, adjoint=False):
        for axis, D in enumerate(factors):
            matrix = D.conj().T if adjoint else D
            x = np.moveaxis(np.tensordot(matrix, x, axes=(1, axis)), 0, axis)
        return x

    def matvec(v):
        x = np.asarray(v).reshape(shape)
        y = np.empty_like(x, dtype=complex)
        y[0] = (wz / 2) * x[0] + (Om / 2) * product(x[1])
        y[1] = -(wz / 2) * x[1] + (Om / 2) * product(x[0], True)
        # Remove tr(H)/d, a global phase; the resulting generator has trace 0.
        for j, wj in enumerate(w):
            axis_shape = [1] * (N + 1)
            axis_shape[j + 1] = q
            diagonal = (wj * (np.arange(q) - nc / 2)).reshape(axis_shape)
            y += diagonal * x
        return (-2j * np.pi * y).ravel()

    return LinearOperator((d, d), matvec=matvec,
                          rmatvec=lambda v: -matvec(v), dtype=np.complex128)


def evolve_mf(N, nc, w, eta1, Om, wz, nbar, times, weights=None,
              *, R=20, seed=0, exact=False, cutoff=1e-6, return_stderr=False):
    """Return (sz, retained), or (sz, retained, stderr) if requested.

    Random-phase estimates are unbiased. Exact mode sums p_k > cutoff without
    renormalization; its error is bounded by the omitted probability. Set
    cutoff=0 for full dense equivalence. Exact stderr=0 means no sampling error.
    Times are microseconds, in any order, including negative values.
    """
    times = np.asarray(times, dtype=float)
    if times.ndim != 1 or not np.all(np.isfinite(times)):
        raise ValueError("times must be finite and one-dimensional")
    if not np.isfinite(cutoff) or cutoff < 0:
        raise ValueError("cutoff must be finite and nonnegative")
    if not exact and (not isinstance(R, (int, np.integer)) or R < 2):
        raise ValueError("R must be an integer >= 2 to estimate standard error")
    A = _generator(N, nc, w, eta1, Om, wz, weights)
    p, retained = _thermal_weights(N, nc, nbar)
    m = p.size
    mean, m2 = np.zeros(times.size), np.zeros(times.size)
    rng = np.random.default_rng(seed)
    samples = np.flatnonzero(p > cutoff) if exact else range(R)
    for count, k in enumerate(samples, 1):
        state = np.zeros(2 * m, dtype=complex)
        if exact:
            state[k] = np.sqrt(p[k])
        else:
            state[:m] = np.sqrt(p) * np.exp(2j * np.pi * rng.random(m))
        values = np.empty(times.size)
        previous = 0.0
        for i, t in enumerate(times):
            dt = t - previous
            if dt != 0:
                state = expm_multiply(dt * A, state, traceA=0.0)
            values[i] = (np.vdot(state[:m], state[:m]).real
                         - np.vdot(state[m:], state[m:]).real)
            previous = t
        if exact:
            mean += values
        else:
            delta = values - mean
            mean += delta / count
            m2 += delta * (values - mean)
    se = np.zeros_like(mean) if exact else np.sqrt(np.maximum(m2, 0) / (R * (R - 1)))
    return (mean, retained, se) if return_stderr else (mean, retained)
