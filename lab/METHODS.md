# Which method answers which question?

The [2016 experiment](https://doi.org/10.1103/PhysRevLett.117.170401) measures one spin coupled to a few axial modes. One can ask which energy levels the preparation occupies, how the spin evolves, or how reliable a predicted fluctuation is. These questions require different checks.

This guide follows the [review of the thermal traces](https://github.com/uwarring82/clos-2016-lab/issues/1#issuecomment-7995377579) and the [benchmark discussion](https://github.com/uwarring82/clos-2016-lab/issues/1#issuecomment-7995377962). **Browser** identifies a local calculation. **Sandbox** identifies an external numerical test with its own inputs and resource limits. **To test** describes an established method whose performance on these presets is unknown. All lab additions are exploratory and have not been reviewed by a person.

## Choosing a calculation

| Method and evidence | What it keeps | Thermal start | Main limitation and a useful check |
|---|---|---|---|
| [Dense exact diagonalization](README.md) · Browser | The complete eigensystem of a finite Hamiltonian, including energy gaps and level populations | The density matrix uses all retained occupations | Increase each phonon cutoff. Compare the trace, long-time fluctuation and effective dimensions separately. |
| [Uncompressed state vectors](vector.js) · Browser | Every amplitude of one finite state. Split steps, Krylov and Chebyshev propagation use different time approximations. | Enumerate Fock inputs where feasible, or average random-phase traces | Vary cutoff and propagation accuracy separately. Increase draws to reduce sampling noise. |
| [Matrix product states](MPS.md) · Browser and [tree tensor networks][spin] · Sandbox | Local mode bases and correlations represented by the retained bond dimensions | The browser pairs each thermal mode with an auxiliary mode. Sampling is another option. | Vary bond cap, mode order, cutoff and step. Check against uncompressed propagation. Discarded weights diagnose only the compression step. |
| [Multiconfiguration time-dependent Hartree][mctdh] (MCTDH) and [multilayer MCTDH][ml] · To test | A variational state built from time-dependent functions in an underlying primitive basis | Sample thermal starts or use a [doubled thermofield representation][tf] | Vary the primitive basis, number of functions, grouping and integration tolerance. Natural populations guide refinement. Verify the observable independently. |
| [Hierarchical equations of motion][heom] (HEOM) · To test | The spin density matrix and a hierarchy representing the influence of a Gaussian bath | Thermal means enter the correlation coefficients | Vary tier depth, closure and time step. Test stability for discrete spectra and compare with short exact traces. |
| [Time-evolving matrix product operators][tempo] (TEMPO) and process tensors · Sandbox | A compressed history of the bath's influence on spin paths | The thermal correlation fixes the influence coefficients | Check time step, memory length and compression tolerance. [Full-memory attempts][tempo-run] stopped early under the test limits. |
| Approximate spin kernels · Sandbox tested the [noninteracting blip approximation][niba] (NIBA) | Spin histories with selected correlations omitted | Thermal averages enter the kernel | A converged quadrature can solve a poor approximation accurately. Compare against a quantum reference, including both signs of detuning. |
| [Semiclassical trajectories][twa] and coherent-state expansions · To test | Truncated Wigner evolves approximate phase-space trajectories. A variational superposition of coherent states is a separate quantum approximation. | Sample a thermal distribution or represent the thermal mixture with additional states | Test the trajectory count or number of configurations and independently check the error in revivals. |

For a common per-mode cutoff $n_c$, the dimension is $d=2(n_c+1)^N$. A state vector needs $d$ complex amplitudes. A dense matrix needs $d^2$. MPS storage grows linearly with the number of sites **at fixed local and bond dimensions**. Those dimensions may need to increase to keep spin errors small. In an undamped chain, phases can drift and correlations can return at late times. A setting that suffices early may fail later. There is no universal growth law across methods.

## From spin flips to a linear force

The symbols follow the lab, with ordinary frequencies in MHz and time in µs. Let $P_\pm=(I\pm\sigma_z)/2$ denote the two spin sectors. The lab starts in $+z$ for the long-chain examples. The paper's prepared hyperfine state is called $|{\downarrow}\rangle$ there. Using the eigenvalue avoids a label ambiguity.

In the oscillator space before truncation, define

```math
D=\prod_j e^{i\eta_j(a_j+a_j^\dagger)},\qquad
V=P_+\otimes I+P_-\otimes D.
```

Under $H'=VHV^\dagger$, the flip term loses its displacement. On the minus branch $Da_jD^\dagger=a_j-i\eta_j$. Expanding the number operator gives

```math
\frac{H'}{h} =
\frac{\Omega}{2}\sigma_x+\frac{\Delta}{2}\sigma_z+
\sum_j\nu_j n_j+P_-\otimes(B+\epsilon I),\qquad
B=\sum_j i\nu_j\eta_j(a_j-a_j^\dagger),\qquad
\epsilon=\sum_j\nu_j\eta_j^2 .
```

The positive shift on one branch changes the relative spin energies. Dropping it would change the physical detuning. A product preparation with spin $+z$ and the observable $\sigma_z$ are invariant. Transform other input states and observables as well. In particular, a spin superposition can become correlated with the modes in this frame.

For independent thermal oscillators, free bath evolution gives

```math
C(t)=\langle B(t)B(0)\rangle =
\sum_j (\nu_j\eta_j)^2\left[(2\bar n_j+1)\cos(2\pi\nu_jt)-i\sin(2\pi\nu_jt)\right].
```

This function has units of MHz². When using angular-frequency couplings, multiply it by $(2\pi)^2$ and use a consistent time unit. The oscillating terms can cancel and reappear. The bath correlation is a separate quantity from the spin-z spectrum on the page. A different mean occupation in each mode need not describe equilibrium at a common temperature.

**Finite bases matter.** The dense solver crops a larger displacement matrix. The browser vectors and MPS exponentiate the finite oscillator coordinate, so their displacement is unitary in the chosen box. A third prescription truncates the linear Hamiltonian itself. The usual oscillator commutator fails at the upper boundary, so these prescriptions need independent cutoff checks. See the [mapping code][map] and [finite-basis comparison][refs].

## What the evidence supports

- **Compression.** The [thermal review][review] reports larger errors against uncompressed traces than the change from raising the bond cap from 12 to 16. In its five tested cases the cap-16 fluctuation exceeded the reference by about 7–11%. Those cases span two four-ion cutoffs at both drives and one five-ion cutoff at the detuned drive. The [six new comparisons](../bench/thermal/README.md) also include five mixed-isotope ions on resonance. At four ions, cutoff 6 and Δ = Ω, the bond increment actually exceeds the remaining peak error. The cutoff-10 references use finite random samples. The range is neither a bound nor a correction factor for other runs.
- **Thermal vectors.** The lab's [Python solver](../numerics/clos_mf.py) and the [sandbox methods study][study] already use random phases. The study's five-ion reference used equal masses, zero detuning, a projected displacement, mode-specific upper levels $(5,11,12,9,21)$ and 16 draws. Its 411,840-dimensional vectors do not isolate compression in the mixed-isotope browser preset. For that comparison, match the mass model, ion order, initial weights, displacement, cutoffs, split steps and sample times.
- **Memory.** The [sandbox TEMPO run][tempo-run] saved a direct one-ion trace through 1.752 drive periods. Its resource stop leaves the longer interval untested. In the [one-ion NIBA study][niba], the predicted spin fell below −1 at +0.700 MHz despite small changes under quadrature refinement. This failure concerns the tested approximation and parameters.
- **Adaptive bases.** The [Heidelberg group's guidance][hd] highlights four to twelve degrees of freedom for traditional MCTDH. Four or five axial modes and one spin make a plausible pilot. Whether a small number of functions can capture the hot mode and its correlations needs a run. Thermofield doubling changes the count.
- **Hierarchy depth.** The undamped correlation has at most $2N$ complex exponentials. With one index per term, an unfiltered hierarchy through total tier $L$ has $\binom{2N+L}{L}$ density operators including the root. For illustration, $L=30$ gives 48,903,492 for four modes. This counts operators given a depth. The occupation of an auxiliary wavefunction does not determine that depth. [Undamped formulations][undamped] exist, and [discrete-mode instabilities][stability] warrant separate tests.

## Scoring proposed external benchmarks

1. **Fix the question first.** Choose the model, preparations, physical units, output times, observable and tolerance before running. Keep a test of a shared finite Hamiltonian separate from a test of the untruncated prediction. Label any calibration set and reserve held-out measurements for comparison.
2. **Establish references.** Start with dense diagonalization and explicit thermal enumeration where feasible. Compare independent propagators, raise cutoffs and reduce step size. At larger sizes, document the sampling error and the remaining systematic checks of the reference. If only mutual agreement is available, say so.
3. **Score the trace and the uncertainty.** Evaluate maximum absolute and root-mean-square differences at common times. For nominal intervals, report their width and empirical coverage over independent repeated runs. Time samples within a trajectory are correlated. Pointwise intervals and simultaneous bands answer different questions. Record failed, unstable or incomplete runs.
4. **Separate the observables.** For the lab window use 97 times from 1 to 13 periods, with a sample variance divisor of 96. Check the mean and standard deviation individually. A finite trace alone cannot identify the infinite-time fluctuation or the effective dimension. Test estimators of those quantities separately against accessible eigensystems.
5. **Measure scaling.** At each ion count, temperature and duration, report which settings meet the chosen tolerance and the corresponding wall time and peak memory. Include the implementation revision, hardware, precision, random seed and draw count where relevant, and a digest identifying the reference. Freeze predictions before comparing with new experimental observations.

### Why the error bars need labels

For normalized retained Fock probabilities $p_k$, use an independent uniform phase for each **joint** Fock configuration $k$ in each draw. The expected outer product of $\sum_k\sqrt{p_k}e^{i\phi_k}|k\rangle$ is the thermal density matrix in that box. With a fixed linear propagator the mean trace is unbiased there. Its estimated pointwise sampling error is the sample standard deviation across independent traces divided by $\sqrt R$. It excludes cutoff, propagation and model errors. See [random-phase trace estimation][phase] and [dynamical typicality][typical].

A nonlinear statistic needs additional care. Let $v_t$ be sample variance across the time window, $z_r$ one trace, and $\bar z$ their mean. Finite sampling adds a positive contribution to the expected value of $v_t(\bar z)$. For independent identically distributed draws with $R>1$, an unbiased estimator of the **variance** of the ideal finite-solver mean trace is

```math
\widehat{\delta^2}=\frac{R\, v_t(\bar z)-R^{-1}\sum_{r=1}^R v_t(z_r)}{R-1}.
```

This is the average temporal covariance over distinct pairs of draws. It may be negative in a noisy run. Clipping or taking a square root changes its statistical properties. Resample whole independent trajectories when assessing derived quantities. Do not count time points as independent draws.

## Sources

The links above point to pinned computational records and the following literature.

- [Iitaka & Ebisuzaki (2004)][phase] on random-phase trace estimation, and [Bartsch & Gemmer (2009)][typical] on typicality.
- [Schollwöck (2011)](https://arxiv.org/abs/1008.3477) on matrix product states.
- [Beck et al. (2000)][mctdh], [Wang & Thoss (2003)][ml] and [thermofield ML-MCTDH][tf] on time-dependent bases.
- [Tanimura (2020)][heom], [Liu et al. (2014)][undamped] and [Dunn et al. (2019)][stability] on hierarchies and stability.
- [Strathearn et al. (2018)][tempo] on tensor compression of path histories.
- [Polkovnikov (2010)][twa] on phase-space methods.

[review]: https://github.com/uwarring82/clos-2016-lab/issues/1#issuecomment-7995377579
[study]: https://github.com/uwarring82/clos-prl-2016-sandbox/blob/099835436740b133afcdbc36ff093828436f3f5c/notes/2026-12-19-methods.md
[map]: https://github.com/uwarring82/clos-prl-2016-sandbox/blob/099835436740b133afcdbc36ff093828436f3f5c/bench/spin/mapping_check.py
[refs]: https://github.com/uwarring82/clos-prl-2016-sandbox/blob/099835436740b133afcdbc36ff093828436f3f5c/bench/spin/reference/README.md
[spin]: https://github.com/uwarring82/clos-prl-2016-sandbox/blob/099835436740b133afcdbc36ff093828436f3f5c/bench/spin/README.md
[tempo-run]: https://github.com/uwarring82/clos-prl-2016-sandbox/blob/099835436740b133afcdbc36ff093828436f3f5c/bench/spin/tempo/README.md
[niba]: https://github.com/uwarring82/clos-prl-2016-sandbox/blob/099835436740b133afcdbc36ff093828436f3f5c/bench/spin/niba/README.md
[phase]: https://doi.org/10.1103/PhysRevE.69.057701
[typical]: https://doi.org/10.1103/PhysRevLett.102.110403
[mctdh]: https://doi.org/10.1016/S0370-1573(99)00047-2
[ml]: https://doi.org/10.1063/1.1580111
[hd]: https://www.pci.uni-heidelberg.de/tc/usr/mctdh/
[tf]: https://arxiv.org/abs/2107.00617
[heom]: https://doi.org/10.1063/5.0011599
[undamped]: https://doi.org/10.1063/1.4870035
[stability]: https://doi.org/10.1063/1.5092616
[tempo]: https://doi.org/10.1038/s41467-018-05617-3
[twa]: https://doi.org/10.1016/j.aop.2010.02.006
