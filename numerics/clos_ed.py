"""Dense exact-diagonalization dynamics for a spin and N harmonic modes."""

import operator

import numpy as np
from scipy.linalg import eigh, expm


def _projected_displacement(nc, eta):
    # Exponentiate on Fock states 0..nc+30, then project onto 0..nc.
    # Exponentiating directly at nc would give a different boundary operator.
    a = np.diag(np.sqrt(np.arange(1, nc + 31, dtype=float)), 1)
    return expm(1j * eta * (a + a.T))[:nc + 1, :nc + 1]


def hamiltonian(N, nc, w, eta1, Om, wz, weights=None):
    """Return (H/hbar)/(2*pi MHz), with all up states before down states."""
    N, nc = operator.index(N), operator.index(nc)
    w = np.asarray(w, dtype=float)
    if N < 1 or nc < 0:
        raise ValueError("N must be positive and nc must be nonnegative")
    if w.shape != (N,) or not np.all(np.isfinite(w) & (w > 0)):
        raise ValueError("w must contain N finite, positive frequencies")
    if not np.all(np.isfinite([eta1, Om, wz])):
        raise ValueError("eta1, Om, and wz must be finite real scalars")

    # weights: normal-mode amplitudes b_j at the spin ion (None = 1 for all modes); eta_j = eta1 * b_j * sqrt(w_1/w_j)
    b = np.ones(N) if weights is None else np.asarray(weights, dtype=float)
    D = np.ones((1, 1), dtype=complex)
    energies = np.zeros(1)
    occupations = np.arange(nc + 1)
    for wj, bj in zip(w, b):
        D = np.kron(D, _projected_displacement(nc, eta1 * bj * np.sqrt(w[0] / wj)))
        energies = np.add.outer(energies, wj * occupations).ravel()

    # D = I + C. The bare sx term supplies the identity in each spin flip.
    flip = (Om / 2) * D
    return np.block([
        [np.diag(energies + wz / 2), flip],
        [flip.conj().T, np.diag(energies - wz / 2)],
    ])


def _thermal_weights(N, nc, nbar):
    """Return normalized Fock probabilities and the pre-normalization trace."""
    means = np.broadcast_to(np.asarray(nbar, dtype=float), (N,))
    if not np.all(np.isfinite(means) & (means >= 0)):
        raise ValueError("nbar must contain finite, nonnegative means")

    weights = np.ones(1)
    retained = 1.0
    for mean in means:
        geometric = (mean / (1 + mean)) ** np.arange(nc + 1)
        norm = geometric.sum()
        retained *= norm / (1 + mean)
        weights = np.kron(weights, geometric / norm)
    return weights, float(retained)


def evolve(N, nc, w, eta1, Om, wz, nbar, times, weights=None):
    """Evolve from spin-up and a product thermal state; times are in us."""
    times = np.asarray(times, dtype=float)
    if times.ndim != 1 or not np.all(np.isfinite(times)):
        raise ValueError("times must be a finite one-dimensional array")

    H = hamiltonian(N, nc, w, eta1, Om, wz, weights)
    weights, retained = _thermal_weights(N, nc, nbar)
    energies, vectors = eigh(H, overwrite_a=True, check_finite=False)
    up = vectors[:weights.size, :]

    # rho(0) in the original basis is diag([weights, zeros]).
    # Transform it and sz = 2*P_up - I into the energy basis.
    rho_e = up.conj().T @ (weights[:, None] * up)
    sz_e = 2 * (up.conj().T @ up)
    sz_e.flat[::sz_e.shape[0] + 1] -= 1
    coefficients = rho_e * sz_e.T

    angular = 2 * np.pi * (energies - energies[0])
    sz = np.empty(times.size)
    for k, t in enumerate(times):
        phase = np.exp(-1j * angular * t)
        sz[k] = ((phase @ coefficients) @ phase.conj()).real
    return sz, retained
