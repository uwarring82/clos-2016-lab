"""Generate the browser's axial presets offline. Derivation and sources in lab/AXIAL.md."""
import json
from pathlib import Path
import numpy as np
from scipy.optimize import fsolve

ROOT = Path(__file__).resolve().parents[1]
# SI exact values and CODATA 2022. Atomic masses are from NIST's isotope table.
U = 1.66053906892e-27
E = 1.602176634e-19
EPSILON_0 = 8.8541878188e-12
HBAR = 6.62607015e-34 / (2 * np.pi)
M_E_U = 5.485799090441e-4
MG_FIRST_IONIZATION_U = 7.646235 * E / (299792458**2 * U)
MG25 = 24.985836976 - M_E_U + MG_FIRST_IONIZATION_U
MG26 = 25.982592968 - M_E_U + MG_FIRST_IONIZATION_U
K_L = np.sqrt(2) * 2 * np.pi / (279.61e-9)  # two perpendicular Raman beams

# Clos et al. supplemental Table III, ordinary MHz, then mean phonon numbers.
TABLE = [
    (.724, .73, [.8]),
    (.707, .95, [.3, 1.0]),
    (.707, 1.28, [.6, 1.1, .9]),
    (.708, 1.37, [.7, 1.0, 1.0, 1.0]),
    (.709, 1.58, [.2, 1.0, 1.1, .7, 2.3]),
]

# Preserve full precision in the historical equal-mass comparison.
LEGACY = {
    4: ([.7079999999999994, 1.226291971758839, 1.7065498560049672, 2.1600789058742187],
        [.26999999999999996, .27663055115615964, .17390853751384344, .06591494220213828]),
    5: ([.709000000000001, 1.2280240226397632, 1.7101009671289167, 2.1658938509645336, 2.6026034364619366],
        [.2414953415699776, .26240760778600103, .1869427174925901, .09319938443335742, .029464257873690353]),
}


def equilibrium(n):
    """Dimensionless equilibrium and Hessian for equal charges and a common spring."""
    def force(x):
        return np.array([x[i] - sum(np.sign(x[i]-x[j])/(x[i]-x[j])**2
                                       for j in range(n) if i != j) for i in range(n)])
    x = fsolve(force, np.linspace(-1, 1, n) * np.sqrt(n), xtol=1e-13)
    x = (x - x[::-1]) / 2
    if np.max(np.abs(force(x))) > 1e-12 or not np.all(np.diff(x) > 0):
        raise ValueError(f'Bad equilibrium for N={n}')
    d = np.abs(x[:, None] - x[None, :])
    np.fill_diagonal(d, np.inf)
    c = d**-3
    return x, np.eye(n) + 2 * (np.diag(c.sum(axis=1)) - c)


def normal_modes(masses, f1, drive, nbar, x, hessian, spin_site=0):
    """Mass-weighted eigenvectors for quantization, displacements for drawing."""
    inv = 1 / np.sqrt(masses)
    val, b = np.linalg.eigh(hessian * np.outer(inv, inv))
    # Center-site nodes in antisymmetric modes can be roundoff-sized.
    # Use the right end as the sign reference when the spin is stationary.
    phase = np.where(np.abs(b[spin_site]) < 1e-12, b[0], b[spin_site])
    b *= np.where(phase < 0, -1, 1)
    b[np.abs(b) < 1e-12] = 0
    v = inv[:, None] * b
    v /= np.linalg.norm(v, axis=0)
    freq = f1 * np.sqrt(val / val[0])
    eta = K_L * b[spin_site] * np.sqrt(HBAR / (2 * U * masses[spin_site] * 2*np.pi*1e6*freq))
    stiffness = (2*np.pi*1e6*f1)**2 * U / val[0]
    length_um = (E**2 / (4*np.pi*EPSILON_0 * stiffness))**(1/3) * 1e6
    return dict(N=len(masses), spinSite=spin_site, drive=drive, nbar=nbar, masses=masses,
                omega=freq.tolist(), eta=eta.tolist(), positions=x.tolist(),
                lengthUm=length_um, vectors=v.T.tolist(), massWeightedVectors=b.T.tolist())


def generate():
    data = []
    for n, (f1, drive, nbar) in enumerate(TABLE, start=1):
        inputs = (f1, drive, nbar, *equilibrium(n))
        if n <= 3:
            old = json.loads((ROOT / f'explorer/preset{n}.json').read_text())['config']
            frequencies, eta_end = old['omega'], old['eta']
        else:
            frequencies, eta_end = LEGACY[n]
        sites = []
        for site in range((n + 1)//2):  # count from the right, omit reflections
            masses = [MG26]*n
            masses[site] = MG25
            chain = normal_modes(masses, *inputs, spin_site=site)
            equal = normal_modes([MG25]*n, *inputs, spin_site=site)
            chain['equalOpticalEta'] = equal['eta']
            equal['omega'] = frequencies
            # Only the end-site inputs were shipped in v0.2.0. Extend their
            # calibration to the other sites with the local mode amplitudes.
            equal['eta'] = eta_end if site == 0 else [
                0.54 * mode[site] * np.sqrt(frequencies[0]/freq)
                for mode, freq in zip(equal['massWeightedVectors'], frequencies)]
            chain['equal'] = equal
            sites.append(chain)
        sites[0]['inner'] = sites[1:]
        data.append(sites[0])
    return data


def format_json(node, indent=0):
    """Keep vector rows together for readable diffs."""
    if isinstance(node, dict):
        items = [json.dumps(k) + ': ' + format_json(v, indent+2) for k, v in node.items()]
        left, right = '{', '}'
    elif isinstance(node, list) and node and isinstance(node[0], (dict, list)):
        items = [format_json(v, indent+2) for v in node]
        left, right = '[', ']'
    else:
        return json.dumps(node, allow_nan=False)
    prefix = '\n' + ' '*indent
    return left + prefix + '  ' + (','+prefix+'  ').join(items) + prefix + right


if __name__ == '__main__':
    (ROOT / 'page/axial.json').write_text(format_json(generate()) + '\n')
