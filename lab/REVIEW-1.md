# Numerical follow-up to issue 1

[Issue 1](https://github.com/uwarring82/clos-2016-lab/issues/1) reviews
[v0.2.0 at 3458be5](https://github.com/uwarring82/clos-2016-lab/commit/3458be5).
**The vacuum benchmark reproduces.** Time stepping dominates the error in
this example. The comparison tests numerical predictions against another
solver. Agreement with experimental data remains an open question.

## What we reproduced

The original cutoff-4 test checks propagation with the same finite
displacement on both sides. A [second regression](mps.test.js) now uses
the default vacuum settings of both the page and `runMPS` (cutoff 6, bond
cap 10, 96 steps per period). It preserves the historical equal-mass,
rounded-recoil inputs under `equal` in [axial.json](../page/axial.json).
Start in +z with zero phonons. Divide the total duration equally between
0, +0.7 and −0.7 MHz, with switches exactly at one and two thirds.

The [reference calculation](../tools/vacuum_reference.py) evolves a full
state in the original spin basis with SciPy's `expm_multiply`, without
time splitting or compression. It exponentiates each displacement with
60 extra levels before cropping. Its values agree with the issue's
printed samples to within 5.5×10⁻¹¹ at three periods and 4.9×10⁻⁹ at
thirteen. To regenerate the references and run the regression separately
from the repository root, use

```sh
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python3 tools/vacuum_reference.py
node --test lab/mps.test.js
```

The table gives the largest absolute difference in ⟨σz⟩ from that reference.
We sampled **every half period** for the three-period protocol and
**every whole period** for the thirteen-period protocol. The reference
cutoff is the highest retained phonon number per mode.

| Ions | Periods | Reference cutoff | 48 steps/period | 96 steps/period | Error ratio | Richardson |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 4 | 3 | 12 | 8.683×10⁻⁴ | 2.173×10⁻⁴ | 3.996 | 2.816×10⁻⁷ |
| 5 | 3 | 9 | 8.894×10⁻⁴ | 2.223×10⁻⁴ | 4.001 | 4.682×10⁻⁷ |
| 4 | 13 | 10 | 1.524×10⁻³ | 3.812×10⁻⁴ | 3.997 | 2.184×10⁻⁶ |
| 5 | 13 | 8 | 2.401×10⁻³ | 6.021×10⁻⁴ | 3.987 | 2.593×10⁻⁶ |

The issue quotes larger thirteen-period maxima of 5.4×10⁻⁴ and 9.3×10⁻⁴.
The whole-period samples published there suffice to check the table above.
They cannot bound excursions between samples. If running the issue's
Python snippet for thirteen periods, set `per_period=3` and take every
third sample. Its default of 8 rounds the number of intervals per stage
and misses the whole-period grid.

Halving the step reduced the error by about four, consistent with the
second-order split. On shared sample times the optional vacuum check
estimates the leading correction with (z₉₆ − z₄₈)/3 and adds it to z₉₆.
This extrapolates an observable. Its accuracy depends on the step size,
cutoff and bond cap, so the correction alone gives no error bound.

## What changes for the experiment

- **Ion order and masses.** The rightmost spin icon in
  [Clos et al., Fig. 2](https://arxiv.org/pdf/1509.07712#page=3)
  motivates the end-ion model. The postselection statement alone does
  not establish the order for each shot. The [axial calculation](AXIAL.md)
  separates the ²⁵Mg⁺/²⁶Mg⁺ mass effect from the optical calibration change.
- **Warm starts.** The solver accepts Fock products and purified thermal
  products. For the new mixed chains at the Table III means, changing
  the bond cap from 12 to 16 changes some spin traces by about 0.04
  over thirteen periods. See the [fixed-detuning checks](MPS.md#sensitivity-of-the-mixed-isotope-thermal-traces).
  Check cutoff, bond and step separately. Filling a bond says little
  about the discarded weight, and even small discarded weight cannot
  rule out other errors.
- **Cost.** The review found an uncompressed state vector competitive
  at cutoff 6 in vacuum. The browser now offers an [uncompressed check](MPS.md#measuring-compression-error)
  for pure Fock inputs up to cutoff 6. It shares the time splitting and
  oscillator cutoff. The independent SciPy propagation remains offline.

## Reading the results

The trace precedes the controls on narrow screens. The page identifies the
release and UTC build time. The solver hashes cover numerical dependencies,
including the shared eigensolver.

The dense solver compares **level populations and spin-z spectral lines**
at each constant detuning, starting from the same preparation. These are
properties of the prepared system, distinct from a bath spectral density.
The [spectral checks](README.md#spin-fluctuations-and-participation)
compare the infinite-time fluctuation δ∞ to a sampled 1–13 period window
and distinguish the paper's component-weighted effective dimension from
the participation number of the mixed populations. The MPS trace alone
does not supply these eigensystem quantities.


## Release checks

`./check.sh` now always checks licences, citations and the generated
artifact alongside numerical and record tests. Browser checks remain
separate. Versioned UI and records do not create a Git tag or impose a
CI gate on Pages. The issue stays open for those repository decisions
and follow-up on thermal convergence.
