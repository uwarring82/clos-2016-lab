## 0.5.0 (2026-12-23 19:57 UTC)

- Start with constant detuning at the preset drive and guide a one-to-three-ion comparison.
- Add microcanonical and time averages beside spin fluctuations; keep older records valid.
- Add labelled keyboard bin readers to both spectral charts.
- State the status under the title, explain the first terms, and link the sister project on echoes and twirling.

## 0.4.0 (2026-12-23 14:54 UTC)

- Compare bond caps 12 and 16 with [six uncompressed thermal references](bench/thermal/README.md), including five mixed-isotope ions on resonance. Report the differences from the printed Fig. 2c statistics.
- Add a [random-phase solver](lab/PHASES.md) with seeded sampling, partial results, pointwise standard errors, jackknife estimates and a correction for sampling noise in the window variance.
- Explore inequivalent spin sites in both simulators. Recalculate mode frequencies, couplings and the diagram for each ordering.
- Add a [methods guide](lab/METHODS.md), the linear spin–boson Hamiltonian, the bath correlation and portable local [comparison records](schema/benchmark-record.json).
- Invite students to share [first impressions](https://github.com/uwarring82/clos-2016-lab/issues/2) after trying the lab.

## 0.3.0 (2026-12-23 13:05 UTC)

- Introduce the experiment with a short guided comparison, reading links and a phone layout with the first trace above the form.
- Draw the perpendicular BR and RR rays, axial kick and isotope-dependent displacements. Use mixed masses by default and keep two equal-mass comparisons.
- Add thermal MPS preparations from Table III, fixed drives for Fig. 2a and approximately Fig. 2b, an excited Fock option and diagnostics for sensitivity to the bond cap.
- Add an optional uncompressed pure-state check and two-grid vacuum extrapolation. Match the vacuum example and API defaults. Document [review 1](lab/REVIEW-1.md) and supply a reference generator.
- Report δ∞, a sampled fluctuation and two effective dimensions beside the dense line spectra. Include release details and solver dependencies in provenance. Preserve earlier records.

## 0.2.0 (2026-12-23)

- Start with a two-ion example, a selectable axial-mode drawing and an inspectable spin trace. Move the labeled Hamiltonian, extra observables, references and limitations below the experiment.
- Set editable detunings to 0, +0.700 and −0.700 MHz. Add one-click return to the resonant sequence.
- Compare three independent preparations at fixed detuning with populated energy levels and spin-z power densities. Export retained lines while accepting older records.
- Add a separate pure-state MPS preview with up to five axial modes, compression diagnostics, a shared-time comparison and its own download.
- Check spectra, mode shapes and MPS propagation numerically. Add optional offline Chromium tests.

0.1.1 (2026-12-22): The default initial spin of 0.1 was DOWN (theta = pi), while the paper starts at sz(0) = +1; corrected the default to UP, explained the prepared-state convention, corrected the citation to Supplemental Material, Table SIII, added the three-ion cutoff limitation, set editable stage defaults to the 13 tau_S window, and added window-mean checks with DOWN negative controls.
