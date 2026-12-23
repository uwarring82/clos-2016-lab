# Engine interface

`require('./lab/engine.js')` exports synchronous `run(config, onProgress)` and `negativity(config, sampleIndex)`. In a browser the classic script loads after explorer/eigen.js and explorer/hermitian.js. Progress receives a fraction from 0 to 1; the page stops work by terminating its worker.

Configuration fields:
- `N`: 1, 2 or 3; `nc`: inclusive mode cutoff (states 0 through nc). Defaults 16, 10, 6; maxima 20, 20, 6.
- `omega[N]`, `eta[N]`, `drive`: mode frequencies, couplings and drive. See [the axial model](AXIAL.md) for the isotope-dependent settings and the earlier equal-mass comparison.
- `stages`: exactly three objects with `det` and positive `duration`.
- `spin: {theta, phi}`: Bloch angles in radians; default theta is 0 (UP, sz = +1).
- `modes[N]`: `{type: "thermal", nbar}`, `{type: "fock", n}` or `{type: "coherent", abs, arg}`.
- `samples`: uniform time samples, supplemented by stage boundaries.

Frequencies are ordinary MHz and times are microseconds.
H = sum_j w_j n_j + (wz/2) sz + (Om/2) (s+ D + s- D^dagger), D = product_j exp(i eta_j (a_j + a_j^dagger)).
U = exp(-2*pi*i*H*t). All spin-up basis states come first. The local Fock phase makes H real; coherent amplitudes are transformed accordingly. Displacements use 30 extra Fock states before projection. Initial states are normalized after projection.

Results contain arrays `t, stage, sx, sy, sz, spinEntropy, norm, stageEnergy`, one occupation array per mode, and `distance: {x, y, z}` arrays. Boundaries belong to the following stage; the final sample belongs to stage 2 (zero-based). Energy is the current stage Hamiltonian expectation in MHz. `pure` identifies an initially pure total state. Spin entropy uses log2 and is entanglement only when pure is true. `backflow: {x, y, z}` sums sampled increases in each pair's trace distance. The largest pair sum is a lower bound over this time window; their total is not generally such a bound. Negativity computes logarithmic negativity of spin versus all modes at the selected sample on request.

Trust flags report how much a curve moves when the cutoff goes from nc-2 (three ions: nc-1) to nc. Each `flags` entry (sx, sy, sz, spinEntropy, distance.x/y/z, occupation.j) has `diff` and `level`: green below 0.01, amber below 0.05, otherwise red. Occupations use pointwise max(1, occupation) denominators. If nc < 3 or the smaller box excludes an entire Fock state, diff is null and the flag is red, not checked. `retained: {value, level}` reports initial population inside the box: amber below 0.99 and red below 0.95. Underflowing coherent-state weight is rejected.

Tests check analytic limits, conservation, state conventions, stage continuity, negative controls and agreement with an independent Python computation at specified tolerances. They also check page behavior with a DOM double, record structure and deterministic builds. They cannot establish convergence at arbitrary parameters, experimental validity, complete backflow optimization, browser layout or human review. No numerical tolerance is an accuracy guarantee for the untruncated model.


## Fixed-detuning spectra

Every dense `run` also returns three `spectra` objects. For each stage detuning, diagonalize the same truncated Hamiltonian used for time evolution. Reuse its eigenvectors to transform **the original, projected and normalized** density operator. The state propagated from earlier stages enters only the time trace. Neither the duration nor the sample grid sets the spectral resolution.

Three optional fields compare spin averages (older records may omit them):

- `microcanonical` is the thermal reference Σ_b P_b (σ_z)_bb over **all** eigenstates of the truncated Hamiltonian. Following Supplemental Eqs. 17–19 of arXiv:1509.07712v2, P_b is proportional to exp[−(E_b−E)²/(dE/2)²], with E = ⟨H⟩ and dE² = ⟨H²⟩−E² in the prepared state. Energies here are divided by h. We normalize after subtracting the largest log weight. Zero energy spread (within roundoff), or an ill-defined ensemble, gives `null`.
- `meanInfinity` is the infinite-time average of ⟨σ_z⟩. It keeps coherences within degenerate energy blocks, using 10⁻¹⁰ MHz from the first level in each block.
- `meanWindow` is the mean over the same 97 times as `deltaWindow`; zero drive gives `null` for both window values.

The page starts with two ions and all stages at Δ = Ω. When the ion count changes, detunings that all match the old drive follow the new drive. Equal detunings share one displayed result. “Try three stages” loads 0, +0.700, −0.700 MHz as a second experiment.

- `energy` and `weight` are paired eigenvalues of H/h (MHz, possibly negative) and populations ρᵢᵢ. Repeated eigenvalues may have basis-dependent individual populations. The sum in each degenerate subspace is invariant.
- `frequency` and `power` are paired positive gaps g in MHz and one-sided weights 2|Σ ρᵢⱼ Zⱼᵢ|² with Z = σz. The sum is over εⱼ − εᵢ = g. This is the line spectrum of the expectation value at fixed detuning. The factor of two accounts for both signs of frequency. The constant component is omitted. This quantity is distinct from a bath spectral density or a two-time noise spectrum.
- The solver treats gaps at most 10⁻¹⁰ MHz as zero and groups gaps within that tolerance of the first frequency in each group. It coherently sums complex contributions before squaring. It omits at most 10⁻⁸ of total non-DC power, retaining ties and leaving the surviving lines unscaled. A constant spin signal can have empty gap arrays.
- For each quantity all three histograms share the bin edges and vertical scale. Each bar height is the sum of weights in a bin divided by its width in MHz. The main view includes at least 99.9% of each retained distribution by limiting only the right edge. Full range and all line data remain available. Neither histogram width nor multiplicity of lines establishes physical broadening.

See [spectral tests](spectra.test.js) for independent peak checks, an exactly degenerate thermal ladder and sensitivity to the initial state. The [MPS preview](MPS.md) returns a time trace only.


## Spin fluctuations and participation

Each fixed-detuning spectrum contains four additional dimensionless quantities. See [Clos et al., Eqs. (4) and (5)](https://arxiv.org/pdf/1509.07712#page=2), [Eqs. (6) and (7)](https://arxiv.org/pdf/1509.07712#page=4) and [the discussion of mixed states](https://arxiv.org/pdf/1509.07712#page=9).

- `deltaInfinity` is the square root of the total oscillatory power **before** removing weak lines. It estimates the infinite-time standard deviation of ⟨σz⟩ in this finite basis. Treating numerically unresolved gaps as identical can affect this limit.
- `deltaWindow` is the sample standard deviation over 97 equally spaced times, including both endpoints at 1 and 13 drive periods. The denominator is 96 as in Eq. (7). This is an illustrative grid with eight samples per period, independent of the switched trace. It may alias fast oscillations. Zero drive has no period and gives `null`.
- `dEff` follows the component-weighted prescription of Eq. (5). For each prepared component α, compute its populations pᵢ|α in the coupled energy basis and average the participation numbers, D_eff = Σα wα / Σᵢ (pᵢ|α)². The weights wα include the thermal Fock probabilities renormalized inside the cutoff. The spin, coherent modes and chosen Fock modes remain pure within each component. For user-defined pure superpositions this extends the paper’s preparation convention.
- `dMix` first forms the mixture populations pᵢ = Σα wα pᵢ|α and then evaluates 1 / Σᵢ pᵢ². This can be large from thermal mixing alone. The two definitions coincide for a single pure preparation. Both values are `null` if neighboring levels lie within 10⁻¹⁰ MHz because the eigenvector basis inside such a block is unresolved.

For the legacy equal-mass two-ion preset at cutoff 10, [issue 1](https://github.com/uwarring82/clos-2016-lab/issues/1) reports rounded estimates. The spectral tests compare with a separate complex-basis diagonalization and check the window against a full unswitched run.

| Δ (MHz) | δ∞ | δ over 1–13 periods | D_eff | D_mix |
| ---: | ---: | ---: | ---: | ---: |
| 0 | 0.19353 | 0.19851 | 3.6613 | 11.3790 |
| +0.700 | 0.14013 | 0.13014 | 4.5193 | 14.3153 |
| −0.700 | 0.10597 | 0.09823 | 2.9778 | 7.5442 |

These checks concern the numerical model. They do not compare with experimental time series.
