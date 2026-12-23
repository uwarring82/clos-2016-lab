# Engine interface

`require('./lab/engine.js')` exports synchronous `run(config, onProgress)` and `negativity(config, sampleIndex)`. In a browser the classic script loads after explorer/eigen.js and explorer/hermitian.js. Progress receives a fraction from 0 to 1; the page stops work by terminating its worker.

Configuration fields:
- `N`: 1, 2 or 3; `nc`: inclusive mode cutoff (states 0 through nc). Defaults 16, 10, 6; maxima 20, 20, 6.
- `omega[N]`, `eta[N]`, `drive`: mode frequencies, couplings and drive from explorer/preset{1,2,3}.json.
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

- `energy` and `weight` are paired eigenvalues of H/h (MHz, possibly negative) and populations ρᵢᵢ. Repeated eigenvalues may have basis-dependent individual populations. The sum in each degenerate subspace is invariant.
- `frequency` and `power` are paired positive gaps g in MHz and one-sided weights 2|Σ ρᵢⱼ Zⱼᵢ|² with Z = σz. The sum is over εⱼ − εᵢ = g. This is the line spectrum of the expectation value at fixed detuning. The factor of two accounts for both signs of frequency. The constant component is omitted. This quantity is distinct from a bath spectral density or a two-time noise spectrum.
- The solver treats gaps at most 10⁻¹⁰ MHz as zero and groups gaps within that tolerance of the first frequency in each group. It coherently sums complex contributions before squaring. It omits at most 10⁻⁸ of total non-DC power, retaining ties and leaving the surviving lines unscaled. A constant spin signal can have empty gap arrays.
- For each quantity all three histograms share the bin edges and vertical scale. Each bar height is the sum of weights in a bin divided by its width in MHz. The main view includes at least 99.9% of each retained distribution by limiting only the right edge. Full range and all line data remain available. Neither histogram width nor multiplicity of lines establishes physical broadening.

See [spectral tests](spectra.test.js) for independent peak checks, an exactly degenerate thermal ladder and sensitivity to the initial state. The [MPS preview](MPS.md) returns a time trace only.
