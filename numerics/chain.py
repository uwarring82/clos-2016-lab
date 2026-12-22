"""Axial normal modes of an N-ion Coulomb chain (equal masses): frequency ratios and mode amplitudes b_j at ion `center` (0 = end ion)."""
import numpy as np
from scipy.optimize import fsolve
def modes(N, center=0):
    if N == 1: return np.array([1.0]), np.array([1.0])
    f = lambda x: np.array([x[i] - sum(np.sign(x[i]-x[j])/(x[i]-x[j])**2 for j in range(N) if j != i) for i in range(N)])
    x = fsolve(f, np.linspace(-1, 1, N)*N**.5)
    A = np.zeros((N, N))
    for i in range(N):
        for j in range(N):
            if i != j: A[i, j] = -2/abs(x[i]-x[j])**3
        A[i, i] = 1 + 2*sum(1/abs(x[i]-x[j])**3 for j in range(N) if j != i)
    ev, V = np.linalg.eigh(A); o = np.argsort(ev)
    return np.sqrt(ev[o]), np.abs(V[center, o])
if __name__ == "__main__":
    for N in (1, 2, 3): print(N, *[np.round(a, 3) for a in modes(N)])
