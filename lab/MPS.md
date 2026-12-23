# Spin dynamics in longer chains

The browser calculates ⟨σz⟩ for a spin initially along +z coupled to one axial mode per ion. A matrix product state (MPS) stores the wavefunction as a sequence of tensors. Each bond joins two neighboring tensors. Its dimension limits how many independent contributions to the entanglement across that cut the simulation can keep. The state carries over between stages.

The [axial model](AXIAL.md) explains the isotope masses, the assumed spin position and the calibration to [Clos et al., supplemental Table III](https://arxiv.org/pdf/1509.07712#page=12). The finite simulations here use the given central parameters without calibrating against time traces. They remain exploratory.

The review build adds [random-phase thermal vectors](PHASES.md) as a second way to evolve a thermal state. [Six matched comparisons](../bench/thermal/README.md) isolate compression at fixed cutoff and time grid. For five ions on resonance, increasing the cap from 12 to 16 changes the trace by up to 0.0265. At cap 16 the largest absolute difference from the 128-draw reference is 0.0551. Both quantities include the same physical time interval. The latter also contains sampling noise.

## Choosing an accuracy check

- **Vacuum.** Refine the time step first. In the signed three-stage example from [review #1](https://github.com/uwarring82/clos-2016-lab/issues/1), changing 48 to 96 steps per drive period reduces the error by about a factor of four. Larger bonds had little effect there. Direct state-vector evolution is also practical at cutoff 6 in the vacuum case.
- **Thermal or excited Fock states.** Compare bond dimensions at the same time step, then raise the phonon cutoff. Compare the same physical times. Errors can be much larger than for vacuum and may persist at the maximum browser settings. Retaining nearly all the initial thermal probability still allows later population to reach the finite basis boundary.
- **Compression.** After a split the code sums the squared Schmidt coefficients outside the retained subspace, then renormalizes. `maxDiscarded` is the largest such weight at one split. `sumDiscarded` adds these weights across all splits. Neither quantity bounds the error in the spin trace. A rank equal to the cap can occur even for very small discarded weights.

## Thermal preparation

Each nonzero-temperature mode is paired with an auxiliary oscillator on the **same MPS site**. For $q=n_c+1$ and $r_j=\bar n_j/(1+\bar n_j)$, initialize

```math
|v_j\rangle=\sum_{n=0}^{q-1}\sqrt{\frac{(1-r_j)r_j^n}{1-r_j^q}}\,|n\rangle_{\mathrm{aux}}|n\rangle_j.
```

All gates act as the identity on the auxiliary index. Tracing it out gives exactly the normalized, truncated thermal mixture before any evolution. Each thermal site has local dimension q². A single Fock state needs only q. This deterministic construction adds no sampling noise. The initial probability inside the cutoff, before normalization, is

```math
P_{\mathrm{kept}}=\prod_{j\,\mathrm{thermal}}(1-r_j^q).
```

The returned `retained` field is this probability. The requested mean occupations refer to the untruncated distributions. For the five-ion case the hottest mode has mean 2.3 and loses about 1.89% of its initial probability at cutoff 10.

### Sensitivity of the mixed-isotope thermal traces

For 13 drive periods at 48 steps per period and cutoff 10, varying the bond cap from 12 to 16 gives the following maximum absolute changes in ⟨σz⟩ over 625 common times. Each column holds one detuning constant throughout. The changes measure sensitivity to one setting. They do not establish convergence of either calculation.

| Ions | Initial probability retained | Δ = 0 | Δ = Ω |
| ---: | ---: | ---: | ---: |
| 4 | 99.848% | 0.03810 | 0.04331 |
| 5 | 97.981% | 0.02650 | 0.04228 |

Run the following from the repository root to repeat this comparison.

```js
const {runMPS} = require('./lab/mps.js');
for (const p of require('./page/axial.json').slice(3)) {
  for (const det of [0, p.drive]) {
    const modes = p.nbar.map(nbar => ({type:'thermal', nbar}));
    const stages = [0,1,2].map(() => ({det, duration:13/(3*p.drive)}));
    const [a,b] = [12,16].map(bond =>
      runMPS({...p, modes, stages, nc:10, bond, stepsPerPeriod:48}));
    console.log(p.N, det, a.retained, Math.max(...a.sz.map((z,i) => Math.abs(z-b.sz[i]))));
  }
}
```

## Propagation

Write the [lab Hamiltonian](README.md) in frequency units with mode energy operator F = Σⱼ ωⱼ nⱼ, detuning Δ, drive Ω and displacement D. The basis change W = diag(I, D†) leaves the initial state and measured σz unchanged. In this basis,

```math
W^\dagger(H/h)W =
\tfrac12(\Omega\sigma_x + \Delta\sigma_z)
+ |{+z}\rangle\langle{+z}|\otimes F
+ |{-z}\rangle\langle{-z}|\otimes D F D^\dagger .
```

This equality uses a **unitary** D. Here each displacement is the exponential of the finite matrix iηⱼ(aⱼ+aⱼ†). The dense lab instead exponentiates in a larger space, then crops. These choices differ at finite cutoff. Raising the cutoff tests sensitivity to the upper boundary.

Each second-order Strang step uses a half spin rotation, a full conditional mode evolution, then a half spin rotation. The conditional gates commute before compression. The spin moves through the mode chain, swapping with each successive mode. The gate on mode j applies Rⱼ = exp(−2πi ωⱼ nⱼ δt) for spin up and Dⱼ Rⱼ Dⱼ† for spin down. For tall purified tensors a complex Householder QR first reduces the matrix to a square factor. A one-sided complex Jacobi singular value decomposition restores an isometric mode tensor and leaves the spin at the center of the canonical form. Each split retains at most `bond` singular values and drops numerical zeros below 10⁻¹³. The sweep direction alternates each step. Each stage uses a uniform step size adjusted to reach its end exactly.

## Numerical verification

Run `node --test lab/mps.test.js lab/vector.test.js`. For two thermal modes at cutoff 3, bond 16, the purified trajectory agrees within 10⁻¹⁰ with a direct weighted sum over all 16 Fock inputs evolved without compression. This checks preparation and propagation within the chosen basis. For one and two mixed-isotope modes, cold thermal initial means 0.2 and (when present) 0.35, cutoff 7, bond 16, the difference from the dense projected-displacement solver at 25 times over 0.75 periods was below 0.0003 at 96 steps per period.

### Measuring compression error

The [uncompressed solver](vector.js) stores all $2q^N$ amplitudes for a pure Fock input. It applies the same Strang split in the complex Fock basis, with no bond truncation. This isolates the effect of compression. Both solvers still share the finite oscillator cutoff and time step.

For the mixed-isotope parameters, start at +z and divide 13 periods equally between detunings 0, +0.7 and −0.7 MHz. With cutoff 6, 96 steps per period and MPS bond cap 10, the maximum absolute difference in ⟨σz⟩ over 1,249 shared samples depends strongly on the preparation.

| Ions | Vacuum | One phonon in each mode |
| ---: | ---: | ---: |
| 4 | 8.13×10⁻⁷ | 0.0452 |
| 5 | 4.22×10⁻⁶ | 0.0734 |

A Fock state with one phonon per mode has a definite occupation in each mode. A thermal state with the same means has population in many Fock states, so these discrepancies do not estimate the thermal error.

### Vacuum benchmark from review #1

The following regression retains the **equal-mass parameters of version 0.2.0**. The spin starts along +z and all modes in the vacuum. Detunings are 0, +0.7 and −0.7 MHz for three equal stages. The MPS cutoff is 6 and the bond cap is 10. The full-state reference uses a cropped large displacement and the original Hamiltonian. This table gives maximum absolute differences in ⟨σz⟩ at six half-period samples over three periods, or at thirteen whole-period samples over thirteen periods. Denser grids in the [review](https://github.com/uwarring82/clos-2016-lab/issues/1) can give larger maxima.

| Ions | Periods | Reference cutoff | 48 steps/period | 96 steps/period | Extrapolated |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 4 | 3 | 12 | 8.68×10⁻⁴ | 2.17×10⁻⁴ | 2.82×10⁻⁷ |
| 5 | 3 | 9 | 8.89×10⁻⁴ | 2.22×10⁻⁴ | 4.68×10⁻⁷ |
| 4 | 13 | 10 | 1.52×10⁻³ | 3.81×10⁻⁴ | 2.18×10⁻⁶ |
| 5 | 13 | 8 | 2.40×10⁻³ | 6.02×10⁻⁴ | 2.59×10⁻⁶ |

When the leading error is proportional to the squared time step, Richardson extrapolation gives (4z₉₆ − z₄₈)/3 on the shared time grid. This reasoning requires nested steps and small higher-order, compression and cutoff effects. It cannot certify the warm trajectories above.

The original short-time tests at cutoff 4 compare against the **same finite-unitary displacement**. At 96 steps per period the differences are below 0.00023 for both chain sizes at the six half-period times. This checks propagation in a small box. [The independent reference generator](../tools/vacuum_reference.py) can regenerate the table or use `--box --cutoff 4` for the older comparison. Use `--mixed` to test the isotope-dependent parameters separately.

## Interface

`runMPS(config, onProgress)` needs `N` from 1 to 5, length-N arrays `omega` and `eta`, positive `drive`, and three `stages` of `{det, duration}`. The worker limit is 13.01 total periods, allowing for rounding at 13 periods. A drive period is 1/Ω in µs for Ω in MHz.

- The optional `modes` array has one entry per mode, each `{type:'thermal', nbar}` or `{type:'fock', n}` with integer n from 0 to `nc`. Omitting `modes` gives the vacuum.
- Function defaults are `nc = 6` (range 3–10), `bond = 10` (2–16) and `stepsPerPeriod = 96` (16–128). The thermal comparison above uses explicit overrides. Optional `stepCounts` overrides the grid with three positive integer counts totaling at most 1668, for exact refinement.
- Progress goes from 0 to 1. Returned fields include `t` in µs, `sz`, zero-based `stage`, `steps`, `maxBond`, `maxDiscarded`, `sumDiscarded` and `retained`. Boundary samples belong to the following stage except for the final time.
- `runVector(config, onProgress)` uses the same timing and +z spin, accepts Fock products up to cutoff 6, ignores `bond` and returns `{t, sz}`.
