# Thermal spin benchmarks

The question is how much information the browser loses when it compresses a thermal state. Compare an uncompressed state vector with a purified matrix product state (MPS) using **the same finite oscillator basis, gates and time grid**. The resulting differences isolate compression up to sampling noise and numerical roundoff. They cannot establish agreement with experimental data.

These calculations follow the [review of v0.3.0](https://github.com/uwarring82/clos-2016-lab/issues/1#issuecomment-7995377579) and the [benchmark discussion](https://github.com/uwarring82/clos-2016-lab/issues/1#issuecomment-7995377962). The [sandbox](https://github.com/uwarring82/clos-prl-2016-sandbox/blob/099835436740b133afcdbc36ff093828436f3f5c/notes/2026-12-19-methods.md) and [Python solver](../../numerics/clos_mf.py) already use random phases. The six cases here use new runs with the mixed-isotope model and a matched split propagator. See the [method guide](../../lab/METHODS.md) and [MPS derivation](../../lab/MPS.md). This is exploratory numerical work without human review.

## Six pinned cases

Each index is both a position in [traces.json](traces.json) and the value accepted by `reference.py --case`. The detuning Δ is in MHz. The cutoff is the highest retained phonon number **per mode**. The peak columns give the largest absolute differences from the stored reference across all 625 spin samples.

| Index | Ions | Cutoff | Δ | Uncompressed inputs | Max pointwise SE | Peak at bond 12 | Peak at bond 16 |
|---:|---:|---:|---:|---|---:|---:|---:|
| 0 | 5 | 10 | 0 | 128 phase draws | 0.00605 | 0.06381 | 0.05506 |
| 1 | 5 | 10 | 1.58 | 96 phase draws | 0.00379 | 0.06687 | 0.06240 |
| 2 | 4 | 10 | 0 | 384 phase draws | 0.00540 | 0.08833 | 0.06220 |
| 3 | 4 | 10 | 1.37 | 384 phase draws | 0.00348 | 0.06246 | 0.05014 |
| 4 | 4 | 6 | 0 | 2,401 Fock inputs | — | 0.10166 | 0.07228 |
| 5 | 4 | 6 | 1.37 | 2,401 Fock inputs | — | 0.08560 | 0.04676 |

For the comparison window, take indices 48, 54, …, 624, i.e. 97 samples from 1 through 13 drive periods. The mean is μ and the sample standard deviation is δ, with divisor 96. This is a fixed synthetic time grid. The last three columns distinguish the sampling uncertainty of the reference fluctuation from the fluctuations predicted by each MPS.

| Index | Reference μ | Reference δ | SE of δ | δ at bond 12 | δ at bond 16 |
|---:|---:|---:|---:|---:|---:|
| 0 | +0.00051 | 0.12450 | 0.00070 | 0.13752 | 0.13502 |
| 1 | −0.20758 | 0.12352 | 0.00054 | 0.13814 | 0.13305 |
| 2 | −0.00029 | 0.12878 | 0.00082 | 0.14843 | 0.14329 |
| 3 | −0.19515 | 0.08209 | 0.00053 | 0.09099 | 0.08992 |
| 4 | −0.00004 | 0.13230 | — | 0.14965 | 0.14169 |
| 5 | −0.18714 | 0.08435 | — | 0.09456 | 0.09198 |

Both MPS traces give larger δ than their matched reference in all six cases. In case 0, increasing the bond cap changes the trace by at most 0.02650, yet the cap-16 trace differs from the sampled reference by up to 0.05506. These observations apply to the specified cases. Avoid using the bond increment as an error bar or using one percentage to correct other runs.

## Protocol and provenance

1. **Preparation.** Use the [axial presets](../../page/axial.json) and the [mixed-isotope end-site convention](../../lab/AXIAL.md) with spin site 0, spin +z and independent thermal modes. [Table III](https://arxiv.org/pdf/1509.07712#page=12) supplies the central drive and mean occupations. Four ions use Ω = 1.37 MHz and means (0.7, 1, 1, 1). Five use Ω = 1.58 MHz and (0.2, 1, 1.1, 0.7, 2.3). The two drives hold Δ at zero or exactly Ω throughout. The latter approximates the setting of Fig. 2b.
2. **Basis.** Truncate each geometric distribution at the stated cutoff, take the product and normalize within the box. Before normalization the retained masses are 0.974785 for four ions at cutoff 6, 0.998478 for four at cutoff 10 and 0.979814 for five at cutoff 10. Exponentiate each displacement in the retained basis. The dense browser solver uses a different finite displacement.
3. **Propagation.** Take 624 symmetric split steps, each lasting 1/(48 Ω) µs. A spin half-step precedes and follows each conditional mode evolution. [reference.cpp](reference.cpp) batches eight full state vectors in double precision. It combines adjacent half-rotations while still sampling at the correct step boundaries. [mps.js](mps.js) calls the browser MPS solver at caps 12 and 16 for three consecutive identical stages of 208 steps.
4. **Ensemble.** Cases 4 and 5 sum all $7^4$ initial Fock states with their thermal weights. Here “exact” means complete enumeration for this finite split propagator. In cases 0–3 the initial amplitude of joint occupation $k$ is $\sqrt{p_k}\exp(i\phi_k)$, with independent uniform phases per configuration and draw. [reference.py](reference.py) initializes NumPy PCG64 with seed 20261223 for each case, filling arrays of shape $((n_c+1)^N,8)$ in C order. Cases at the same dimension share random numbers, so comparisons across detunings can be correlated.
5. **Uncertainty.** For $R$ phase draws the stored `sz` is the pointwise mean, and `se` is the sample standard deviation across draws divided by $\sqrt R$. The stored `sdSE` is the delete-one-draw jackknife standard error of δ. For each draw omitted, compute δ of the remaining mean trace on the same 97 times. Multiply the population standard deviation of these $R$ values by $\sqrt{R-1}$. The table reports δ of the mean trace without bias correction. The mean trace is unbiased for this finite propagator, while δ is nonlinear. The [method guide](../../lab/METHODS.md#why-the-error-bars-need-labels) discusses the difference. Enumerated cases use `null` for both sampling uncertainties. No band here includes cutoff or time discretization error, and a pointwise standard error does not describe the uncertainty of a maximum.
6. **Identity.** Each entry contains `reference`, `referenceHash`, `bond12` and `bond16`. The reference includes numerical inputs, ensemble metadata, the trace and sampling errors. Stored trajectories and errors are rounded to ten decimal places. The digest covers the entire stored reference including its sampled values, excluding the two MPS curves. Compute SHA-256 over `json.dumps(reference, sort_keys=True, separators=(',', ':'), allow_nan=False).encode('utf-8')` in Python or copy the hash directly from the selected entry.

## Rechecking the results

The initial runs used an AMD EPYC 9V74, Python 3.12.16, NumPy 2.3.5, SciPy 1.17.0, GNU C++ 14.2.0 with `-std=c++17 -O3 -march=native -ffast-math`, and Node.js 24.24.0. The case-specific reference kernels were consolidated into the generator here. The original C++ propagation with Python input preparation took about 140 and 105 CPU seconds for cases 0 and 1, 29 seconds each for cases 2 and 3, and about 17–18 CPU seconds per enumeration in cases 4 and 5. Case 0 combined an initial 32 draws with the next 96. Timings exclude compilation, MPS runs and postprocessing. They are indicative and do not predict browser latency. Peak memory was not measured.

From the repository root, run any of the following offline. The generator needs a GNU-compatible C++ compiler, Python with NumPy and SciPy, and Node.js. The first command checks the stored records without compiling.

```sh
python3 -m unittest discover -s tests -p test_benchmarks.py
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python3 bench/thermal/reference.py --case 4
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python3 bench/thermal/reference.py
```

By default the generator compares with the pinned file. The absolute tolerances are $2\times10^{-9}$ for reference values and $2\times10^{-8}$ for MPS curves. Floating-point details may vary with the CPU and compiler. A deliberate full regeneration with `--write` replaces the file and may change its reference hashes. Review those changes and rerun the tests before rebuilding the page.

## Comparing an external method

Import one JSON record at a time in the browser, up to 1,000,000 bytes. The local comparison uses the [benchmark record schema](../../schema/benchmark-record.json), distinct from the dense run format. Copy `referenceHash` from the matched case. This identifies the target and its numerical reference. It does not certify that the contributor simulated the same model.

- Supply `format` equal to `clos-benchmark-v1`, a nonblank `method` up to 80 characters, and a `settings` object. Document the code revision, gates, basis, tolerances, random stream and any departure from the reference inputs. A method using a different cutoff or propagator tests more than compression.
- Give elapsed wall time in `elapsedMs`, peak memory as a nonnegative JavaScript safe integer in `peakBytes` and a brief `hardware` description up to 200 characters. Use `null` for unavailable measurements. Include timing scope and memory instrumentation in `settings`.
- Provide `periods` as 625 numbers $i/48$ for $i=0,\ldots,624$. Give `sz` at exactly those times with the initial spin +1. The spin range is [−1, 1] with a numerical allowance of $10^{-8}$. Never clip a failed solver to make it pass.
- Set `uncertainty` to `null` if unavailable. Otherwise include `kind` and `values`, the latter a sequence of 625 nonnegative magnitudes up to 2 in spin units. Use `pointwise-se` for one sampling standard error, `absolute-bound` for a stated bound on absolute error, or `estimate` for a heuristic estimate. Explain the scope and derivation in `settings`. The importer displays the contributor's interpretation without verifying its coverage.
- All top-level fields are required. Additional fields belong inside `settings`. Use finite JSON numbers. The [importer](../../page/comparison.js) additionally matches the reference hash to a pinned target and checks $|t_i/\tau_S - i/48| < 10^{-9}$ at every index.

The following example repackages the stored cap-12 trajectory for case 4 as a **format check**. Replace the trajectory and method details with the contributor's own results for a new comparison.

```python
import json
from pathlib import Path

case = json.loads(Path("bench/thermal/traces.json").read_text())[4]
record = dict(
    format="clos-benchmark-v1", referenceHash=case["referenceHash"],
    method="MPS format check", settings={"bond": 12, "source": "stored case 4"},
    elapsedMs=None, peakBytes=None, hardware=None,
    periods=[i / 48 for i in range(625)], sz=case["bond12"], uncertainty=None,
)
Path("benchmark-example.json").write_text(json.dumps(record, allow_nan=False))
```
