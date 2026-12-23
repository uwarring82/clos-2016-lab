# Provenance

Source repository: https://github.com/uwarring82/clos-prl-2016-sandbox
Source commit: 099835436740b133afcdbc36ff093828436f3f5c

FILES.md records copied files and expected SHA-256 hashes. Numerical Python sources are pinned to upstream commit 6ff363c. Presets retain only configuration objects from the source files.

AI authorship: OpenAI Codex wrote the added engine, page, checks and documentation. Texts were edited with Claude (Anthropic). These additions are exploratory and not reviewed by a person. The independent Python reference uses scipy.linalg.expm and the imported Hamiltonian implementation.

This is a new calculation using published central parameters. No measured time series or historical simulation code is included. Code: MIT. Text and figures: CC BY 4.0. See LICENSE and LICENSE-text.


## Browser extension, v0.2.0, 2026-12-23

OpenAI Codex wrote the interface changes, axial illustration, spectral analysis, MPS preview and accompanying tests and documentation. No human review is implied. [The numerical benchmark](https://github.com/uwarring82/clos-prl-2016-sandbox/blob/099835436740b133afcdbc36ff093828436f3f5c/notes/2026-12-19-spin-benchmark-plan.md) motivates the three example detunings. The sequential protocol and fixed-detuning spectral comparison are new.

`page/axial.json` retains the pinned presets for one to three ions and the four- and five-ion drive, frequencies and recoil parameters from [n4.json](https://github.com/uwarring82/clos-prl-2016-sandbox/blob/099835436740b133afcdbc36ff093828436f3f5c/bench/methods/results/n4.json) and [n5.json](https://github.com/uwarring82/clos-prl-2016-sandbox/blob/099835436740b133afcdbc36ff093828436f3f5c/bench/methods/results/n5.json). Positions and signed eigenvectors were calculated from the equal-mass equilibrium and Hessian in `numerics/chain.py`. [The axial tests](tests/test_axial.py) check each eigenpair, equilibrium and the end-ion coupling convention. The drawing is schematic. The MPS solver uses pure vacuum motion and is independent of the [thermal cap-96 calculations](https://github.com/uwarring82/clos-prl-2016-sandbox/blob/099835436740b133afcdbc36ff093828436f3f5c/bench/methods/CAP96.md).


## Isotope and thermal update, v0.3.0, 2026-12-23

OpenAI Codex implemented this update after [Claude’s review of 3458be5](https://github.com/uwarring82/clos-2016-lab/issues/1). [Numerical follow-up](lab/REVIEW-1.md) separates checks of that historical version from the new thermal results. No human review or fitting to measured time series is implied.

- [Axial modes](lab/AXIAL.md) records the NIST masses, optical geometry, calibration and source locations. `tools/generate_axial.py` generates `page/axial.json`. Its nested `equal` records retain the old frequencies and recoil. The new defaults use mixed masses. The other equal-mass option uses the same optical geometry as the mixed model.
- [Longer chains](lab/MPS.md) describes the deterministic thermal purification and separate uncompressed check. The browser has no dependency on the sandbox Julia results. The legacy regressions use the issue’s published reference samples, independently regenerated with `tools/vacuum_reference.py`.
- [Fluctuations and participation](lab/README.md#spin-fluctuations-and-participation) documents how the two densities lead to fluctuation and effective dimension estimates. The page uses a synthetic uniform 97-point grid for comparison with the 1–13 period window. The MPS worker reports its mean and sample deviation only for 13-period constant drives on a matching nested grid.
- `metadata.json` fixes the release label and UTC timestamp for repeatable builds. The dense hash covers the UTF-8 sources of `explorer/eigen.js`, `explorer/hermitian.js` and `lab/engine.js` in order. The MPS hash covers `explorer/eigen.js`, `lab/mps.js`, `lab/vector.js` and `page/worker.js`. File boundaries use a newline, a semicolon and a newline as in the worker assembly. Both downloads include the actual numerical inputs.


## Thermal comparison, v0.4.0, 2026-12-23

OpenAI Codex implemented this update following the [v0.3.0 review](https://github.com/uwarring82/clos-2016-lab/issues/1#issuecomment-7995377579) and the [methods discussion](https://github.com/uwarring82/clos-2016-lab/issues/1#issuecomment-7995377962). The reference curves are fresh calculations. The numerical engines and six comparison cases are unchanged from [review candidate 8768b33](https://github.com/uwarring82/clos-2016-lab/commit/8768b33633313304433bb60320c83a8412e627f6). The [invitation for student feedback](https://github.com/uwarring82/clos-2016-lab/issues/2) is open.

- [Six pinned comparisons](bench/thermal/README.md) include all input parameters, uncertainty definitions and regeneration instructions. Each independent reference uses Python and C++ with SciPy matrix exponentiation. The paired MPS curves use the lab's JavaScript engine. The grid, basis, placement and gate convention match.
- [Browser random phases](lab/PHASES.md) adapt the approach already used in the sandbox and in `numerics/clos_mf.py`. The browser and the reference generator use independent random number implementations. A common seed does not imply matching individual phase draws across implementations.
- [Spin sites](lab/AXIAL.md) are numbered from zero at the right end in machine records. Inward placements are alternatives to the Fig. 2 assumption. Each calculation holds the lowest frequency, thermal means and optical calibration fixed while changing the ordering.
- [Comparison records](schema/benchmark-record.json) identify the reference by hash. Import checks the format, hash, grid and numerical ranges. The contributor is responsible for matching the physical model and explaining any differences. The hash identifies the target and cannot authenticate another solver's claims.
- The [methods guide](lab/METHODS.md) distinguishes lab results, sandbox evidence and possible future calculations. The tests do not establish convergence in cutoff or time step, or agreement with experimental measurements.
