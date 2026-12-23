# Axial modes with two magnesium isotopes

The model follows the end-spin icon in [Clos et al., Fig. 2(b)](https://arxiv.org/pdf/1509.07712#page=3). One ²⁵Mg⁺ ion carries the spin and the other ions are ²⁶Mg⁺. The figure suggests an end site. The [description of order postselection](https://arxiv.org/pdf/1509.07712#page=11) does not by itself identify that site or specify an order for every shot. We model a single ordering. The solver counts from the addressed end (index 0). Reflection of the entire chain preserves these frequencies and the magnitudes of the couplings.

[Table III of the preprint](https://arxiv.org/pdf/1509.07712#page=12) supplies the central values for the lowest frequency, the drive, and the thermal mean occupations. The higher frequencies and all couplings below are calculated from the model. The reported highest-to-lowest ratio provides a check independent of the fit to the lowest frequency.

| Ions | Lowest frequency (MHz) | Drive (MHz) | Thermal means in mode order | Highest / lowest, paper | Mixed masses | Equal masses |
| ---: | ---: | ---: | --- | ---: | ---: | ---: |
| 1 | 0.724 | 0.73 | 0.8 | 1.00(1) | 1 | 1 |
| 2 | 0.707 | 0.95 | 0.3, 1.0 | 1.73(1) | 1.73271 | 1.73205 |
| 3 | 0.707 | 1.28 | 0.6, 1.1, 0.9 | 2.41(1) | 2.40118 | 2.40832 |
| 4 | 0.708 | 1.37 | 0.7, 1.0, 1.0, 1.0 | 3.05(1) | 3.03928 | 3.05096 |
| 5 | 0.709 | 1.58 | 0.2, 1.0, 1.1, 0.7, 2.3 | 3.67(1) | 3.65766 | 3.67081 |

For four and five ions the mixed-mass ratios lie about 0.011 and 0.012 below the reported centers, respectively. Using the isotope masses does not guarantee closer numerical agreement with the published ratio. We retain this discrepancy. No individual higher mode has been adjusted to fit. The model assumes a harmonic axial potential common to all singly charged ions, with no radial coupling, trap anharmonicity or residual heating.

## From equilibrium to recoil

Write κ for the axial spring constant and take the length unit ℓ = [e²/(4πε₀κ)]¹ᐟ³. Equal charges have the same dimensionless equilibrium positions regardless of masses. These positions solve

```math
x_i = \sum_{l\ne i}\frac{x_i-x_l}{|x_i-x_l|^3},\qquad
K_{il} = -\frac{2}{|x_i-x_l|^3}\quad(i\ne l),\qquad
K_{ii} = 1-\sum_{l\ne i}K_{il}.
```

With the dimensionless diagonal mass matrix M in atomic mass units and atomic mass constant u, diagonalize the real symmetric matrix

```math
M^{-1/2} K M^{-1/2} b_j=\lambda_j b_j,
\qquad b_j^T b_k=\delta_{jk},
\qquad \nu_j=\nu_1\sqrt{\lambda_j/\lambda_1}.
```

Here ν₁ is the measured lowest frequency. Calibrate κ = u(2πν₁)²/λ₁ separately for each chain, using Hz. This calibration permits changes in the physical length scale between chains while preserving dimensionless equilibrium geometry. Numerical mode vectors `massWeightedVectors[j]` store **b**ⱼ. The illustration uses `vectors[j]`, proportional to M⁻¹ᐟ² **b**ⱼ and normalized to unit Euclidean norm. Mixed masses give in-phase motion with slightly unequal displacements in the lowest mode.

The [Raman beams RR and BR](https://arxiv.org/pdf/1509.07712#page=11) are perpendicular and their wave-vector difference lies along the ion chain. Approximating both wavelengths by 279.61 nm gives |Δk| = √2 · 2π / (279.61 nm). The transverse projections cancel. For the addressed ion of mass m₀ = uM₀₀ and ordinary frequency νⱼ in Hz, the quantized displacement in [Eqs. (9)–(10)](https://arxiv.org/pdf/1509.07712#page=7) gives

```math
\eta_j = |\Delta k|\,b_{0j}\sqrt{\frac{\hbar}{2m_0\,2\pi\nu_j}}.
```

The phase convention makes b₀ⱼ positive for every mode. A signed arrow in the diagram describes relative motion within a mode at one phase.

## Separating isotope effects and optical calibration

The historical [v0.2.0 data](https://github.com/uwarring82/clos-2016-lab/blob/3458be509708dba9d4446c0367a052fd501070f0/page/axial.json) used equal masses and a fixed single-ion scale of 0.54. The wavelength-based single-ion value at 0.724 MHz is 0.53118. That difference is optical calibration, with no contribution from spectator masses. Compare `eta` with `equalOpticalEta` to isolate the mass change while holding ν₁ and the beam geometry fixed. The latter uses the mass of ²⁵Mg⁺ for every ion. The `equal` object independently preserves the historical frequencies and 0.54-based couplings for numerical regression.

| Chain | Mode | Mixed η | Equal η, same optics | Isotope change | v0.2.0 η |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 4 | 1 | 0.26171 | 0.26857 | −2.56% | 0.27000 |
| 4 | 2 | 0.27236 | 0.27517 | −1.02% | 0.27663 |
| 4 | 3 | 0.17832 | 0.17299 | +3.08% | 0.17391 |
| 4 | 4 | 0.06873 | 0.06557 | +4.83% | 0.06591 |
| 5 | 1 | 0.23378 | 0.24005 | −2.61% | 0.24150 |
| 5 | 2 | 0.25655 | 0.26084 | −1.64% | 0.26241 |
| 5 | 3 | 0.18967 | 0.18582 | +2.07% | 0.18694 |
| 5 | 4 | 0.09691 | 0.09264 | +4.60% | 0.09320 |
| 5 | 5 | 0.03059 | 0.02929 | +4.46% | 0.02946 |

## Rebuilding and checking

The ion masses use [NIST neutral isotope masses](https://physics.nist.gov/cgi-bin/Compositions/stand_alone.pl?ele=Mg) minus one electron plus the mass equivalent of the [first ionization energy](https://physics.nist.gov/PhysRefData/Handbook/Tables/magnesiumtable1.htm), 7.646235 eV. The conversion uses [CODATA 2022](https://physics.nist.gov/cuu/Constants/Table/allascii.txt). This gives approximately 24.9852884 u and 25.9820444 u. The tiny isotope dependence of the ionization energy is neglected.

Run `python3 tools/generate_axial.py` from the repository root to regenerate [the preset data](../page/axial.json) offline, then `python3 tools/build_page.py` to embed them. The generator needs NumPy and SciPy. Numerical precision in the JSON exceeds experimental precision to avoid rounding in propagation. The [axial tests](../tests/test_axial.py) independently solve the generalized eigenproblem K**v** = λM**v**, check the two-ion analytic limit, recover the couplings from the two beam vectors, verify the physical scale and compare the preserved presets. Regeneration is checked to a numerical tolerance because eigenvector rounding may vary across machines.
