# Provenance

Source repository: https://github.com/uwarring82/clos-prl-2016-sandbox
Source commit: 099835436740b133afcdbc36ff093828436f3f5c

FILES.md records copied files and expected SHA-256 hashes. Numerical Python sources are pinned to upstream commit 6ff363c. Presets retain only configuration objects from the source files.

AI authorship: OpenAI Codex wrote the added engine, page, checks and documentation. Texts were edited with Claude (Anthropic). These additions are exploratory and not reviewed by a person. The independent Python reference uses scipy.linalg.expm and the imported Hamiltonian implementation.

This is a new calculation using published central parameters. No measured time series or historical simulation code is included. Code: MIT. Text and figures: CC BY 4.0. See LICENSE and LICENSE-text.


## Browser extension, 2026-12-23

OpenAI Codex wrote the interface changes, axial illustration, spectral analysis, MPS preview and accompanying tests and documentation. No human review is implied. [The numerical benchmark](https://github.com/uwarring82/clos-prl-2016-sandbox/blob/099835436740b133afcdbc36ff093828436f3f5c/notes/2026-12-19-spin-benchmark-plan.md) motivates the three example detunings. The sequential protocol and fixed-detuning spectral comparison are new.

`page/axial.json` retains the pinned presets for one to three ions and the four- and five-ion drive, frequencies and recoil parameters from [n4.json](https://github.com/uwarring82/clos-prl-2016-sandbox/blob/099835436740b133afcdbc36ff093828436f3f5c/bench/methods/results/n4.json) and [n5.json](https://github.com/uwarring82/clos-prl-2016-sandbox/blob/099835436740b133afcdbc36ff093828436f3f5c/bench/methods/results/n5.json). Positions and signed eigenvectors were calculated from the equal-mass equilibrium and Hessian in `numerics/chain.py`. [The axial tests](tests/test_axial.py) check each eigenpair, equilibrium and the end-ion coupling convention. The drawing is schematic. The MPS solver uses pure vacuum motion and is independent of the [thermal cap-96 calculations](https://github.com/uwarring82/clos-prl-2016-sandbox/blob/099835436740b133afcdbc36ff093828436f3f5c/bench/methods/CAP96.md).
