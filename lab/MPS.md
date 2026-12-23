# A short spin trace for longer ion chains

The browser preview evolves **one spin initially along +z and one axial mode per ion, each in its ground state**. The spin sits at the end of the chain. For each stage the output is the spin projection ⟨σz⟩. The state carries over between stages. Start with one drive period per stage and change the sign of the detuning to explore its effect.

A matrix product state (MPS) stores the wavefunction as a chain of tensors. Each bond joins two neighboring tensors. Its dimension limits how many independent contributions to the entanglement across that cut the simulation can keep. A larger bond permits more correlations and takes longer to compute.

## What to check

- Increase `stepsPerPeriod` to test the time step. A drive period is 1/Ω in µs for Ω in MHz. Far from resonance a larger detuning introduces an additional short time scale.
- Increase `nc` to test the number of local phonon levels. Each oscillator uses states 0 through `nc` inclusive.
- Increase `bond` to test loss of entanglement information. Each split discards the sum of squared Schmidt coefficients outside the retained subspace, then renormalizes. `maxDiscarded` is the largest such weight at one split. `sumDiscarded` adds these weights across all splits. Neither quantity bounds the error in the spin trace. Both can be tiny even with a coarse time step or too few phonon levels.

Change one setting at a time and compare the same physical times. The preview does not propagate the thermal mixtures used in the experiments or in the separate sandbox benchmarks. It implements a new browser solver. The axial frequencies, recoil parameters and drive for four and five ions come from the pinned sandbox configurations for [four ions](https://github.com/uwarring82/clos-prl-2016-sandbox/blob/099835436740b133afcdbc36ff093828436f3f5c/bench/methods/results/n4.json) and [five ions](https://github.com/uwarring82/clos-prl-2016-sandbox/blob/099835436740b133afcdbc36ff093828436f3f5c/bench/methods/results/n5.json).

## Propagation

Write the [lab Hamiltonian](README.md) in frequency units with mode energy operator F = Σⱼ ωⱼ nⱼ, detuning Δ, drive Ω and displacement D. The basis change W = diag(I, D†) leaves the initial state and measured σz unchanged. In this basis,

```math
W^\dagger(H/h)W =
\tfrac12(\Omega\sigma_x + \Delta\sigma_z)
+ |{+z}\rangle\langle{+z}|\otimes F
+ |{-z}\rangle\langle{-z}|\otimes D F D^\dagger .
```

This equality uses a **unitary** D. Here each displacement is the exponential of the finite matrix iηⱼ(aⱼ+aⱼ†). The dense lab instead exponentiates in a larger space, then crops. These choices differ at finite cutoff. Raising the cutoff tests sensitivity to the upper boundary.

Each second-order Strang step uses a half spin rotation, a full conditional mode evolution, then a half spin rotation. The conditional gates commute before compression. The spin moves through the mode chain, swapping with each successive mode. The gate on mode j applies Rⱼ = exp(−2πi ωⱼ nⱼ δt) for spin up and Dⱼ Rⱼ Dⱼ† for spin down. A one-sided complex Jacobi singular value decomposition restores an isometric mode tensor and leaves the spin at the center of the canonical form. Each split retains at most `bond` singular values and drops numerical zeros below 10⁻¹³. The sweep direction alternates each step. Each stage uses a uniform step size adjusted to reach its end exactly.

## Checks and reproducibility

Run `node --test lab/mps.test.js`. For Δ = 0, +0.7, −0.7 MHz with one drive period per stage and bond 10, the maximum absolute difference in ⟨σz⟩ on the indicated sample grid was

| Ions | Reference | MPS cutoff | 48 steps/period | 96 steps/period |
| --- | --- | ---: | ---: | ---: |
| 1 | Dense lab, cutoff 12, 49 times | 9 | 0.00250 | 0.000623 |
| 2 | Dense lab, cutoff 8, 49 times | 9 | 0.000983 | 0.000246 |
| 4 | Full state, cutoff 4, every half period | 4 | 0.000869 | 0.000217 |
| 5 | Full state, cutoff 4, every half period | 4 | 0.000889 | 0.000222 |

The last two comparisons use the same finite unitary displacement as the MPS. They test short-time evolution within that box. They cannot establish convergence with respect to the phonon cutoff. The following independent reference applies the original Hamiltonian to the full state without MPS compression. Pass the corresponding `omega`, `eta`, and `drive` values from [the test](mps.test.js).

```python
import numpy as np
from scipy.linalg import expm
from scipy.sparse.linalg import LinearOperator, expm_multiply

def check(omega, eta, drive):
    q = 5
    N, d = len(omega), q**len(omega)
    a = np.diag(np.sqrt(np.arange(1, q)), 1)
    D = [expm(1j*h*(a+a.T)) for h in eta]
    E = np.array(omega) @ np.indices((q,)*N).reshape(N, d)

    def kick(v, sign):
        y = v.reshape((q,)*N)
        for U in D:
            y = np.tensordot(y, U.T if sign == 1 else U.conj(), axes=(0, 0))
        return y.ravel()

    psi = np.zeros(2*d, complex)
    psi[0] = 1
    out = []
    for det in [0, .7, -.7]:
        def h(v):
            u, w = v.reshape(2, d)
            return np.r_[(E+det/2)*u + drive/2*kick(w, 1),
                         (E-det/2)*w + drive/2*kick(u, -1)]

        H = LinearOperator((2*d, 2*d), matvec=h, rmatvec=h, dtype=complex)
        tau = -1j*np.pi/drive
        for _ in range(2):
            psi = expm_multiply(tau*H, psi, traceA=tau*2*E.sum())
            out.append(np.sum(abs(psi[:d])**2)-np.sum(abs(psi[d:])**2))
    return out
```

## Interface

`runMPS(config, onProgress)` needs `N` from 1 to 5, length-N arrays `omega` and `eta`, positive `drive`, and three `stages` of `{det, duration}`. The worker limit is 13.01 total periods, allowing for rounding at 13 periods. Optional parameters are `nc` (3–10, default 6), `bond` (2–16, default 8), and `stepsPerPeriod` (16–128, default 48). Progress goes from 0 to 1. Returned fields include `t` in µs, `sz`, zero-based `stage`, `steps`, `maxBond`, `maxDiscarded` and `sumDiscarded`. Boundary samples belong to the following stage except for the final time.
