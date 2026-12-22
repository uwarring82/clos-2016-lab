# Spin–phonon numerical lab

An offline page for exploring spin–phonon dynamics, spin entropy, mode occupations and trace distances through three consecutive stages. **exploratory, not reviewed by a person**.

Open `docs/index.html` directly in a modern browser. Choose parameters and press Run; three ions take about a minute. Calculation runs locally in a worker. You can stop it or download a JSON run record.

Reference: Clos et al., Phys. Rev. Lett. 117, 170401 (2016), https://doi.org/10.1103/PhysRevLett.117.170401.
This is a new calculation; it uses neither the paper's data nor the paper's code. It is not a reproduction of the paper. The preset parameters are central values published in the paper (Supplemental Material, Table SIII); the ion chain is approximated with equal masses and the spin on an end ion.

The paper calls the prepared state |↓⟩ (the F = 3 hyperfine state) and also a “pure excited state”; in the convention of this page it is sz = +1, UP.

For three ions nc is at most 6 here, while the paper used nc = 9 to 20, so three-ion results here are less accurate than in the paper.

The model supports 1 to 3 ions with a finite cutoff. Default nc values are 16, 10 and 6; maxima are 20, 20 and 6. Three ions support only up to nc 6. Cutoff comparisons and retained initial population are diagnostics, not accuracy guarantees. Finite time sampling can miss backflow.

The default initial spin is theta = 0 (UP). On load and when the ion count changes, each stage defaults to 13/(3*drive) µs, rounded to four decimals, with drive in MHz and tau_S = 1/drive µs. The total is approximately 13 tau_S (17.8, 13.7 or 10.2 µs); durations remain editable and detuning defaults to zero.

`tests/paper.test.js` compares the time-averaged spin from 1/drive to 13/drive, with detuning equal to drive. The one-ion mean is compared with the measured Fig. 2(c) value 0.01(2); the two-ion target −0.196 is an engine regression value. Explicit DOWN initial states provide negative controls. No fluctuation comparison is made. This only tells the two initial spin states apart.

Run `./check.sh` with locally installed Node.js and Python 3, NumPy and SciPy. It runs numerical, record and page checks offline, including a fresh-build comparison. Select another installed interpreter with `PYTHON=/path/to/python ./check.sh`. Rebuild the page with `python3 tools/build_page.py`. See [lab/README.md](lab/README.md) for the engine interface and test limitations.

Code licence: MIT. Text and figures: CC BY 4.0. See LICENSE and LICENSE-text; CITATION.cff says how to cite.

AI authorship: OpenAI Codex wrote the added engine, page, tests and documentation. Texts were edited with Claude (Anthropic). These additions have not been reviewed by a person.

Source repository: https://github.com/uwarring82/clos-prl-2016-sandbox at commit `099835436740b133afcdbc36ff093828436f3f5c`. [FILES.md](FILES.md) records copied files and hashes; [PROVENANCE.md](PROVENANCE.md) describes their origin.
