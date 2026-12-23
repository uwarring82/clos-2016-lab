# Random-phase thermal vectors

A thermal mode has many possible phonon numbers. Enumerating all of their combinations can be expensive. In this calculation each random vector contains every retained combination at once. Averaging over many draws cancels the interference between different occupation tuples. The spin trace carries a sampling standard error at every time.

The [sandbox methods benchmark](https://github.com/uwarring82/clos-prl-2016-sandbox/blob/099835436740b133afcdbc36ff093828436f3f5c/notes/2026-12-19-methods.md) and [the lab’s matrix-free Python solver](../numerics/clos_mf.py) already use random-phase thermal states. The [browser implementation](vector.js) adopts that preparation and uses the same finite displacement, second-order time split and step grid as the [MPS solver](MPS.md). This makes compression differences measurable with sampling uncertainty. The sandbox benchmark used different cutoffs by mode, a different propagator and equal masses. It is a separate calculation.

## What is averaged

Write $q=n_c+1$, $r_j=\bar n_j/(1+\bar n_j)$ and $p_{j,k}=r_j^k/\sum_{m=0}^{q-1}r_j^m$ for the truncated probability of occupation $k$ in mode $j$. For draw $s$ prepare

```math
|\psi_s\rangle=|+z\rangle\otimes
\sum_{\mathbf n}\sqrt{\prod_j p_{j,n_j}}\,e^{i\phi_{s,\mathbf n}} |\mathbf n\rangle .
```

Each **joint** Fock tuple receives its own uniform phase. For independent phases the expectation of the projector is exactly the normalized thermal state inside this box. A single draw propagates across all stages, preserving the correlations between different times. The observable from draw $s$ is $z_s(t)=\langle\psi_s(t)|\sigma_z|\psi_s(t)\rangle$.

For $S$ draws the sample mean $\bar z(t)$ is unbiased for this finite model at the chosen step size. The reported standard error is

```math
\operatorname{SE}[\bar z(t)]=
\sqrt{\frac{\sum_s [z_s(t)-\bar z(t)]^2}{S(S-1)}} .
```

This measures sampling noise at one time. It excludes time-step error, omitted Fock states, the model assumptions and experimental uncertainties. A one-standard-error band has no guaranteed coverage for a single point or for a whole trace. In particular, two draws can happen to give nearly identical values. Choose the draw count before inspecting the result for a fixed-sample comparison.

## Fluctuations over periods 1–13

For a fixed detuning, 13 periods and an exactly aligned grid, take 97 equally spaced samples from period 1 through 13 inclusive. Define $V(x)=\sum_i(x_i-\bar x)^2/96$, where $\bar x$ is the **time** mean. The displayed sample deviation $\delta=\sqrt{V(\bar z)}$ is computed from the ensemble-mean trace. Averaging the deviations of the separate draws would measure a different quantity.

Even an unbiased trace can give a biased variance. The same-draw terms in $V(\bar z)$ include sampling noise. Averaging only cross-draw covariances gives

```math
\widehat{\delta^2}_\mathrm{cross}=
\frac{S\,V(\bar z)-S^{-1}\sum_s V(z_s)}{S-1}.
```

This estimates the finite model’s window variance without sampling bias. It can be negative, particularly with few draws. The record preserves the signed value in `correctedVariance`. Taking its square root does not give an unbiased estimate of the deviation.

For either statistic $g$, remove **one whole trajectory** at a time and recompute $g_{(-s)}$. The jackknife estimate is $\sqrt{(S-1)\sum_s(g_{(-s)}-\overline{g_{(-s)}})^2/S}$. This respects the time correlations in a draw. It can be unreliable for small samples or a deviation near zero. Removing one of only two draws leaves no cross-draw pair, so `varianceSE` is then `null`.

## Repeating a calculation

`runThermalVectors(config, onProgress, onDraw)` runs synchronously inside a dedicated worker. Stop a long calculation by terminating the worker. After each completed draw from the second onward, `onDraw` receives a snapshot of the same form as the return value. A partial result uses only completed draws. `onProgress` reports a fraction of all requested propagation steps.

- Inputs follow [the MPS interface](MPS.md#interface) with spin +z, 1–5 modes, a common cutoff 3–10, all modes thermal, 2–128 draws and an unsigned 32-bit seed. Each of three stages has at least one step. The total is capped at 1,668 steps and 13.01 periods. A bond cap has no role in this solver.
- The result gives `t` in µs, `sz`, `se`, `stage`, `steps` per draw, `draws` completed, `seed` and `retained`, the product of the mode probabilities inside the initial box before renormalization. `window` contains `count`, `mean`, `sd`, `sdSE`, `correctedVariance` and `varianceSE`. It is `null` unless the three equal-duration stages have equal detunings, equal step counts, 13 periods in total and a step count divisible by 104 in total.
- The pseudorandom stream uses [Blackman and Vigna’s xoshiro128** 1.1](https://prng.di.unimi.it/xoshiro128starstar.c). Four initial words come from successive additions of 0x9e3779b9 to the seed modulo $2^{32}$, applying the MurmurHash3 32-bit finalizer to each sum. Divide unsigned output words by $2^{32}$ and multiply by $2\pi$. Enumerate tuples with the last mode varying fastest. Continue the stream across draws. A repeated seed with the same configuration reuses the same draws, including the prefix of a longer run.
- Each draw holds $2q^N$ complex physical amplitudes. Reusing the buffers keeps state storage independent of the number of draws. The leading computational cost per step is proportional to $Nq^{N+1}$. A five-mode calculation at cutoff 10 can take minutes.

From the repository root, an example for four ions on resonance is

```js
const {runThermalVectors} = require('./lab/vector.js');
const p = require('./page/axial.json')[3];
const modes = p.nbar.map(nbar => ({type:'thermal', nbar}));
const stages = [0,0,0].map(det => ({det, duration:13/(3*p.drive)}));
const r = runThermalVectors({...p, modes, stages, nc:6, stepsPerPeriod:48,
  draws:16, seed:20261223});
console.log(r.retained, r.window);
```

With the mixed-isotope end-spin parameters this gives initial weight 0.974785, window deviation 0.131867 and estimated sampling SE 0.004680. The cutoff here is deliberately small for comparison with enumeration.

## Numerical checks

Run `node --test lab/vector.test.js lab/mps.test.js`. For two mixed-isotope modes on resonance, cutoff 3 and 48 steps per period, the test enumerates all 16 Fock inputs and compares 64 ensembles of 32 random vectors with seeds 20261223 through 20261286. Over the 624 positive times and all ensembles, RMS trace error was 0.03525 and RMS reported pointwise SE was 0.03618. The enumerated window variance was 0.049258. Mean raw variance was 0.050472 and mean corrected variance was 0.049097. These are checks at one setting. The tests also compare the correction against explicit cross-draw covariance sums and check both jackknife formulas, switching times, vacuum limits and reproducible progressive snapshots.
