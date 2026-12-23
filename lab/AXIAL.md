# Axial modes with two magnesium isotopes

One ²⁵Mg⁺ ion carries the spin and the other ions are ²⁶Mg⁺. The default end position follows the icon in [Clos et al., Fig. 2(b)](https://arxiv.org/pdf/1509.07712#page=3). The [description of order postselection](https://arxiv.org/pdf/1509.07712#page=11) does not by itself identify that site or specify an order for every shot. The lab tests one arrangement at a time. Site 0 is the right end in the diagram. Reflection of the entire chain preserves the frequencies and the magnitudes of the couplings, so only sites up to the middle are offered.

[Table III of the preprint](https://arxiv.org/pdf/1509.07712#page=12) supplies the central values for the lowest frequency, the drive, and the thermal mean occupations. The higher frequencies and all couplings below are calculated from the model. The reported highest-to-lowest ratio provides a check independent of the fit to the lowest frequency.

| Ions | Lowest frequency (MHz) | Drive (MHz) | Thermal means in mode order | Highest / lowest, paper | Mixed masses | Equal masses |
| ---: | ---: | ---: | --- | ---: | ---: | ---: |
| 1 | 0.724 | 0.73 | 0.8 | 1.00(1) | 1 | 1 |
| 2 | 0.707 | 0.95 | 0.3, 1.0 | 1.73(1) | 1.73271 | 1.73205 |
| 3 | 0.707 | 1.28 | 0.6, 1.1, 0.9 | 2.41(1) | 2.40118 | 2.40832 |
| 4 | 0.708 | 1.37 | 0.7, 1.0, 1.0, 1.0 | 3.05(1) | 3.03928 | 3.05096 |
| 5 | 0.709 | 1.58 | 0.2, 1.0, 1.1, 0.7, 2.3 | 3.67(1) | 3.65766 | 3.67081 |

For four and five ions with the spin at the end, the mixed-mass ratios lie about 0.011 and 0.012 below the reported centers, respectively. Using the isotope masses does not guarantee closer numerical agreement with the published ratio. We retain this discrepancy. No individual higher mode has been adjusted to fit. The model assumes a harmonic axial potential common to all singly charged ions, with no radial coupling, trap anharmonicity or residual heating.

## What moving the spin changes

The frequency ratios alone do not uniquely establish the ion order at the quoted precision. The kick depends on how much the **addressed site** moves in each mode. For example, moving the spin one site inward in the four-ion chain reduces η₂ by a factor of about 3.2 and increases η₄ by a factor of about 3.1.

| Ions | Spin site | Highest / lowest | Mixed-mass η in order of increasing frequency |
| ---: | ---: | ---: | --- |
| 3 | 0 | 2.40118 | 0.30287, 0.28886, 0.14741 |
| 3 | 1 | 2.42465 | 0.30462, 0, 0.28442 |
| 4 | 0 | 3.03928 | 0.26171, 0.27236, 0.17832, 0.06873 |
| 4 | 1 | 3.06427 | 0.26331, 0.08521, 0.16793, 0.21275 |
| 5 | 0 | 3.65766 | 0.23378, 0.25655, 0.18967, 0.09691, 0.03059 |
| 5 | 1 | 3.67354 | 0.23513, 0.12078, 0.09379, 0.19387, 0.13919 |
| 5 | 2 | 3.69593 | 0.23541, 0, 0.17390, 0, 0.20785 |

With the spin at the center, reflection symmetry makes the center ion stationary in every antisymmetric mode. These modes have zero kick even if thermally populated. They still contribute energies to the full spectrum. Changing the site keeps the Table III drive rate and preset occupation means in frequency order, and recalibrates the trap curvature to keep ν₁ fixed. These choices isolate sensitivity to placement at matched ν₁. The inner-site examples have no separate experimental calibration. The [review comment](https://github.com/uwarring82/clos-2016-lab/issues/1#issuecomment-7995377579) motivates this comparison.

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

The [Raman beams RR and BR](https://arxiv.org/pdf/1509.07712#page=11) are perpendicular and their wave-vector difference lies along the ion chain. Approximating both wavelengths by 279.61 nm gives |Δk| = √2 · 2π / (279.61 nm). The transverse projections cancel. For the addressed site s of mass mₛ = uMₛₛ and ordinary frequency νⱼ in Hz, the quantized displacement in [Eqs. (9)–(10)](https://arxiv.org/pdf/1509.07712#page=7) gives

```math
\eta_j = |\Delta k|\,b_{sj}\sqrt{\frac{\hbar}{2m_s\,2\pi\nu_j}}.
```

The phase convention makes bₛⱼ positive whenever the spin moves. At a node the right end sets the sign. Components below 10⁻¹² in magnitude are set to zero to remove numerical roundoff in the symmetry nodes. A signed arrow in the diagram describes relative motion within a mode at one phase.

## Separating isotope effects and optical calibration

The historical [v0.2.0 data](https://github.com/uwarring82/clos-2016-lab/blob/3458be509708dba9d4446c0367a052fd501070f0/page/axial.json) used equal masses and a fixed single-ion scale of 0.54. The paper also quotes 0.54 in [Table I](https://arxiv.org/pdf/1509.07712#page=8) and the [Fig. 6 caption](https://arxiv.org/pdf/1509.07712#page=10), which uses 0.71 MHz for its illustration. The wavelength-based single-ion scale is 0.53118 at 0.724 MHz, about 1.6% below 0.54, and 0.53753 at 0.707 MHz. This change in calibration is independent of the spectator masses. The table below compares end sites.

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

The top-level record for each chain describes site 0. For s > 0 use `inner[s-1]`. In each record, compare `eta` with `equalOpticalEta` to isolate the mass change while holding the site, ν₁ and the beam geometry fixed. The latter uses the mass of ²⁵Mg⁺ for every ion. At the end site `equal` preserves the old frequencies and 0.54-based couplings. For inner sites this model applies the same calibration to the new site’s mode amplitudes. Both location and mass model enter the exported run settings. Older records omit the site and used the end by default.

The ion masses use [NIST neutral isotope masses](https://physics.nist.gov/cgi-bin/Compositions/stand_alone.pl?ele=Mg) minus one electron plus the mass equivalent of the [first ionization energy](https://physics.nist.gov/PhysRefData/Handbook/Tables/magnesiumtable1.htm), 7.646235 eV. The conversion uses [CODATA 2022](https://physics.nist.gov/cuu/Constants/Table/allascii.txt). This gives approximately 24.9852884 u and 25.9820444 u. The tiny isotope dependence of the ionization energy is neglected.

Run `python3 tools/generate_axial.py` from the repository root to regenerate [the preset data](../page/axial.json) offline, then `python3 tools/build_page.py` to embed them. The generator needs NumPy and SciPy. Numerical precision in the JSON exceeds experimental precision to avoid rounding in propagation. The [axial tests](../tests/test_axial.py) independently solve the generalized eigenproblem K**v** = λM**v**, check the two-ion analytic limit, recover the couplings from the two beam vectors, verify the physical scale and compare the preserved presets. Regeneration is checked to a numerical tolerance because eigenvector rounding may vary across machines.
