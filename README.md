# Spin–phonon numerical lab

**v0.4.0 · 2026-12-23 14:54 UTC** · [Open the lab](https://uwarring82.github.io/clos-2016-lab/) · [Review of v0.3.0](https://github.com/uwarring82/clos-2016-lab/issues/1#issuecomment-7995377579) · [Methods discussion](https://github.com/uwarring82/clos-2016-lab/issues/1#issuecomment-7995377962)

For offline use, [save the single HTML file](https://raw.githubusercontent.com/uwarring82/clos-2016-lab/main/docs/index.html) and open it in a modern browser. Computations run locally in stoppable workers. The page has no external dependencies. The additions are **exploratory, not reviewed by a person**.

**Trying the lab as a student?** A few lines after ten minutes can help. [Share your first impressions in issue #2](https://github.com/uwarring82/clos-2016-lab/issues/2). What was confusing, missing or unexpected?

## A first experiment

The page starts a two-ion example. Change the mode in the diagram to see in-phase motion or stretching. Then change **stage 2** to zero and run again. The time trace should now pass through its first switch as if the first two stages were one. The first two spectra should match because the two detunings are equal.

- **[Spectra](https://uwarring82.github.io/clos-2016-lab/#spectra)** compare occupied energy levels and spin-z oscillation power for three fixed detunings, each with the same initial state. Compare the finite-window fluctuations with δ∞ and examine both effective dimensions. Change the binning or inspect individual lines. The time trace instead follows all three stages consecutively.
- **[More observables](https://uwarring82.github.io/clos-2016-lab/#more)** includes the three spin components, occupations, entropy, trace distances, a sampled backflow bound and optional logarithmic negativity. The dense engine supports thermal, Fock and coherent preparations for one to three ions. Three ions may take over a minute.
- **[Longer chains](https://uwarring82.github.io/clos-2016-lab/#mps)** offers matrix product states (MPS) and random-phase thermal vectors for one to five ions. Start with the thermal preparation, switch between the two constant detunings, or try a custom three-stage protocol. The pure-state options are vacuum or one phonon per mode. Change a numerical setting and repeat to compare shared times. See [derivation and benchmarks](lab/MPS.md).
- **[Model](https://uwarring82.github.io/clos-2016-lab/#model)** labels the Hamiltonian and gives frequencies, coupling parameters and spectral conventions.

Both native downloads include a version, UTC build time, solver hash, ion masses in u, mode frequencies and recoil factors. The dense record includes the line arrays and a result digest. Earlier records without spectra remain valid. The longer-chain download uses a separate format with method `random-phase`, `locally-purified-mps` or `pure-state-mps`. The latter can include a full-vector comparison at cutoffs up to 6. Vacuum runs can also include a two-step-size extrapolation.

## Comparing thermal simulations

1. Open the [six benchmark runs](https://uwarring82.github.io/clos-2016-lab/#comparison). Pick a chain and detuning. Move the time slider to see where compression changes the spin. The lower plot shows differences against an uncompressed reference.
2. Select **Try these settings**, then **Random phases**. Start with four ions at cutoff 6 for a quick check against a complete thermal sum. At least two completed draws are needed to save a partial result. Reusing the seed repeats the same sequence from the start. See [thermal sampling](lab/PHASES.md).
3. Under **Spin site, masses & accuracy**, move the spin to the center of five ions and select mode 2 or 4. In both modes the spin ion stays still by symmetry. Its coupling vanishes. The reference curves assume an end spin, so the lab skips automatic comparisons after this change.
4. See [which method answers which question](lab/METHODS.md) and [how to compare another solver](bench/thermal/README.md). Local JSON imports need the matching reference digest and all 625 times. No files are sent to a server.

## Physics and limitations

[Clos et al., Phys. Rev. Lett. 117, 170401 (2016)](https://doi.org/10.1103/PhysRevLett.117.170401).
These calculations use published parameters. The paper’s measured series and original simulation code are not used. It is not a reproduction of the paper. [Table III of the preprint](https://arxiv.org/pdf/1509.07712#page=12) provides the lowest axial frequency, Raman drive and thermal occupations. [The axial model](lab/AXIAL.md) derives higher frequencies, mode shapes and recoil from ²⁵Mg⁺ and ²⁶Mg⁺ masses and perpendicular Raman beams. The end-spin position follows the icon in Fig. 2 as a model assumption. Choose equal masses with the same optics to isolate isotope effects. Choose the v0.2 calibration to recover the earlier equal-mass parameters.

### Four and five ions

| Ions | ν₁ (MHz) | Ω (MHz) | Initial thermal means, lowest mode first |
|---:|---:|---:|---|
| 4 | 0.708 | 1.37 | 0.7, 1, 1, 1 |
| 5 | 0.709 | 1.58 | 0.2, 1, 1.1, 0.7, 2.3 |

The page uses 13 periods at Δ = 0 for Fig. 2a and takes Δ = Ω as an approximation for Fig. 2b. At the thermal defaults (cutoff 10, bond 12 and 48 steps per period), the initial probability retained is 99.848% or 97.981%. **These thermal runs are unconverged.** Changing the bond cap to 16 moves the spin by as much as 0.043 over the four combinations. In [six comparisons](bench/thermal/README.md), bond 16 gives window fluctuations 7–11% above the uncompressed references. The comparisons use identical cutoffs and time splits. Two sum all Fock inputs, four use random phases. The three sources of numerical uncertainty from compression, finite basis and time stepping need separate checks. The vacuum benchmark uses different states, masses and numerical settings. It cannot certify thermal accuracy.

### One to three ions

The prepared state |↓⟩ in the paper (F = 3) corresponds to sz = +1, UP, on this page.

For three ions nc is at most 6 here, while the paper used nc = 9 to 20, so three-ion results here are less accurate than in the paper.

The dense model supports 1 to 3 ions with a finite cutoff. Default cutoffs are 16, 10 and 6. Maxima are 20, 20 and 6. Cutoff comparisons and retained initial population are diagnostics, not accuracy guarantees. Finite time sampling can miss backflow.

The default initial spin is theta = 0 (UP). On load and when the ion count changes, each stage defaults to 13/(3*drive) µs, rounded to four decimals, with drive in MHz and tau_S = 1/drive µs. The total is approximately 13 tau_S (17.8, 13.7 or 10.2 µs). Durations remain editable. The editable detunings default to 0, +0.700 and −0.700 MHz, following the [signed numerical benchmark](https://github.com/uwarring82/clos-prl-2016-sandbox/blob/099835436740b133afcdbc36ff093828436f3f5c/notes/2026-12-19-spin-benchmark-plan.md) for one and two ions. The negative detuning is a sign check. The three-stage protocol is an illustrative extension. **Set all Δ to zero** restores the previous resonant sequence.

`tests/paper.test.js` compares the time-averaged spin from 1/drive to 13/drive, with detuning equal to drive. The one-ion mean is compared with the measured Fig. 2(c) value 0.01(2). The two-ion target −0.196 is an engine regression value. Explicit DOWN initial states provide negative controls. The mean checks only tell the two initial spin states apart. A separate mixed-isotope regression gives a one-ion fluctuation of 0.308 using the 97-point grid. This differs from 0.23(2) in Fig. 2(c). Even the uncompressed five-ion calculation at Δ = Ω gives μ ≈ −0.208 and δ ≈ 0.124, compared with −0.12(1) and 0.08(1) in the figure. The preset does not determine the precise experimental detuning or include readout imperfections.

## Development

Run `./check.sh` with locally installed Node.js and Python 3, NumPy and SciPy. It runs numerical, record and page checks offline, including the licence check and a fresh-build comparison. Select another installed interpreter with `PYTHON=/path/to/python ./check.sh`. Rebuild the page with `python3 tools/build_page.py`. See [lab/README.md](lab/README.md) for the engine interface and test limitations.

For optional browser tests install Python Playwright and use `CHROMIUM=/path/to/chromium python3 tests/page/browser.py` or omit `CHROMIUM` with a Playwright Chromium installation. The script opens the generated file offline. It tests all three workers, overlays, imported files, partial results, downloads, stop and restart, five viewport widths, and absence of HTTP requests. Regenerate all six benchmark cases separately with `OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python3 bench/thermal/reference.py` using a GNU-compatible C++ compiler. It is separate from the dependency-light release suite.

Code licence: MIT. Text and figures: CC BY 4.0. See LICENSE and LICENSE-text. CITATION.cff says how to cite.

AI authorship: OpenAI Codex wrote the added engine, page, tests and documentation. Texts were edited with Claude (Anthropic). These additions have not been reviewed by a person.

Source repository: https://github.com/uwarring82/clos-prl-2016-sandbox at commit `099835436740b133afcdbc36ff093828436f3f5c`. [FILES.md](FILES.md) records copied files and hashes. [PROVENANCE.md](PROVENANCE.md) describes their origin.
