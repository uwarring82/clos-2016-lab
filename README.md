# Spin–phonon numerical lab

[Open the lab](https://uwarring82.github.io/clos-2016-lab/) or open `docs/index.html` directly in a modern browser. All computations run locally in stoppable workers. The page has no external dependencies. The additions are **exploratory, not reviewed by a person**.

## A first experiment

The page starts a two-ion example. Change the mode in the diagram to see in-phase motion or stretching. Then change **stage 2** to zero and run again. The time trace should now pass through its first switch as if the first two stages were one. The first two spectra should match because the two detunings are equal.

- **[Spectra](https://uwarring82.github.io/clos-2016-lab/#spectra)** compare occupied energy levels and spin-z oscillation power for three fixed detunings, each with the same initial state. Change the binning or inspect individual lines. The time trace instead follows all three stages consecutively.
- **[More observables](https://uwarring82.github.io/clos-2016-lab/#more)** includes the three spin components, occupations, entropy, trace distances, a sampled backflow bound and optional logarithmic negativity. The dense engine supports thermal, Fock and coherent preparations for one to three ions. Three ions may take over a minute.
- **[Longer chains](https://uwarring82.github.io/clos-2016-lab/#mps)** uses a separate pure-state matrix product state (MPS) solver for one to five ions. The preparation is spin up with all axial modes in the vacuum. It returns ⟨σz⟩ and compression diagnostics. Change a numerical setting and repeat to compare shared times. See [derivation and benchmarks](lab/MPS.md).
- **[Model](https://uwarring82.github.io/clos-2016-lab/#model)** labels the Hamiltonian and gives frequencies, coupling parameters and spectral conventions.

The dense run record includes the line arrays and a result digest. Existing records without spectra remain valid. The MPS download is a separate record marked `method: "pure-state-mps"`, with its own solver hash, configuration and result. The dense record schema does not apply to it.

## Physics and limitations

[Clos et al., Phys. Rev. Lett. 117, 170401 (2016)](https://doi.org/10.1103/PhysRevLett.117.170401).
These calculations use published parameters. The paper’s measured series and original simulation code are not used. It is not a reproduction of the paper. The preset parameters are central values published in the paper (Supplemental Material, Table SIII). The ion chain is approximated with equal masses and the spin on an end ion.

The paper calls the prepared state |↓⟩ (the F = 3 hyperfine state) and also a “pure excited state”; in the convention of this page it is sz = +1, UP.

For three ions nc is at most 6 here, while the paper used nc = 9 to 20, so three-ion results here are less accurate than in the paper.

The dense model supports 1 to 3 ions with a finite cutoff. Default nc values are 16, 10 and 6; maxima are 20, 20 and 6. Three ions support only up to nc 6. Cutoff comparisons and retained initial population are diagnostics, not accuracy guarantees. Finite time sampling can miss backflow.

The default initial spin is theta = 0 (UP). On load and when the ion count changes, each stage defaults to 13/(3*drive) µs, rounded to four decimals, with drive in MHz and tau_S = 1/drive µs. The total is approximately 13 tau_S (17.8, 13.7 or 10.2 µs). Durations remain editable. The editable detunings default to 0, +0.700 and −0.700 MHz, following the [signed numerical benchmark](https://github.com/uwarring82/clos-prl-2016-sandbox/blob/099835436740b133afcdbc36ff093828436f3f5c/notes/2026-12-19-spin-benchmark-plan.md) for one and two ions. The negative detuning is a sign check. The three-stage protocol is an illustrative extension. **Set all Δ to zero** restores the previous resonant sequence.

`tests/paper.test.js` compares the time-averaged spin from 1/drive to 13/drive, with detuning equal to drive. The one-ion mean is compared with the measured Fig. 2(c) value 0.01(2). The two-ion target −0.196 is an engine regression value. Explicit DOWN initial states provide negative controls. No fluctuation comparison is made. This only tells the two initial spin states apart.

## Development

Run `./check.sh` with locally installed Node.js and Python 3, NumPy and SciPy. It runs numerical, record and page checks offline, including a fresh-build comparison. Select another installed interpreter with `PYTHON=/path/to/python ./check.sh`. Rebuild the page with `python3 tools/build_page.py`. See [lab/README.md](lab/README.md) for the engine interface and test limitations.

For optional browser tests install Python Playwright and use `CHROMIUM=/path/to/chromium python3 tests/page/browser.py` or omit `CHROMIUM` with a Playwright Chromium installation. The script opens the generated file offline. It tests control changes, downloads, stop and restart, five viewport widths, and absence of HTTP requests. It is separate from the dependency-light release suite.

Code licence: MIT. Text and figures: CC BY 4.0. See LICENSE and LICENSE-text. CITATION.cff says how to cite.

AI authorship: OpenAI Codex wrote the added engine, page, tests and documentation. Texts were edited with Claude (Anthropic). These additions have not been reviewed by a person.

Source repository: https://github.com/uwarring82/clos-prl-2016-sandbox at commit `099835436740b133afcdbc36ff093828436f3f5c`. [FILES.md](FILES.md) records copied files and hashes. [PROVENANCE.md](PROVENANCE.md) describes their origin.
