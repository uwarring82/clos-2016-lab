// Fock and locally purified thermal matrix product state (MPS) preview. See MPS.md.
// Worker dependency: explorer/eigen.js. All frequencies are in MHz, t in µs.
if (typeof module !== 'undefined' && typeof eigen === 'undefined') {
  require('node:vm').runInThisContext(require('node:fs').readFileSync(__dirname + '/../explorer/eigen.js', 'utf8'));
}

function runMPS(config, onProgress) {
  'use strict';
  const {N, omega, eta, drive, stages, nc = 6, bond = 10, stepsPerPeriod = 96} = config;
  const integer = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;
  const vector = x => Array.isArray(x) && x.length === N && x.every(Number.isFinite);
  if (!integer(N, 1, 5) || !integer(nc, 3, 10) || !integer(bond, 2, 16) ||
      !integer(stepsPerPeriod, 16, 128) || !vector(omega) || !vector(eta) ||
      omega.some(w => w <= 0) || !(Number.isFinite(drive) && drive > 0) ||
      !Array.isArray(stages) || stages.length !== 3 ||
      stages.some(s => !Number.isFinite(s.det) || !Number.isFinite(s.duration) || s.duration <= 0) ||
      stages.reduce((a,s) => a + s.duration, 0) * drive > 13.01) {
    throw new RangeError('Check the MPS limits and use at most 13 drive periods.');
  }
  const {spin, modes: initialModes} = config;
  const allowed = m => (m?.type === 'fock' && integer(m.n, 0, nc))
                   || (m?.type === 'thermal' && Number.isFinite(m.nbar) && m.nbar >= 0)
                   || (m?.type === 'coherent' && m.abs === 0);
  if ((spin !== undefined && spin !== 1 && spin?.theta !== 0) ||
      (initialModes !== undefined && (!Array.isArray(initialModes) ||
       initialModes.length !== N || !initialModes.every(allowed)))) {
    throw new RangeError('Use spin up and a thermal or Fock state for each mode.');
  }
  const counts = config.stepCounts === undefined
    ? stages.map(s => Math.max(1, Math.ceil(s.duration * drive * stepsPerPeriod - 1e-12)))
    : config.stepCounts;
  if (!Array.isArray(counts) || counts.length !== 3 ||
      !counts.every(k => integer(k, 1, 1668)) || counts.reduce((x,y) => x+y, 0) > 1668) {
    throw new RangeError('Check the three stage step counts. The total must not exceed 1668.');
  }
  const q = nc + 1;
  const zeros = n => new Float64Array(n);
  const complex = n => ({re: zeros(n), im: zeros(n)});
  const result = {retained: 1, t: [0], sz: [1], stage: [0], maxBond: 1, maxDiscarded: 0, sumDiscarded: 0, steps: 0};

  // In the rephased Fock basis, D is real orthogonal. Exponentiate the
  // finite (a+a†) to keep it unitary, unlike a cropped infinite D.
  const x = zeros(q*q);
  for (let i = 1; i < q; i++) x[(i-1)*q+i] = Math.sqrt(i);
  const {values, vectors} = eigen(x, q);
  function displacement(h) {
    const d = zeros(q*q);
    for (let i = 0; i < q; i++) for (let j = 0; j < q; j++) {
      for (let k = 0; k < q; k++) {
        d[i*q+j] += vectors[i*q+k] * vectors[j*q+k] * Math.cos(h*values[k] + (j-i)*Math.PI/2);
      }
    }
    return d;
  }
  const ds = eta.map(displacement);

  // The change of frame diag(I,D†) leaves +z and σz invariant. Mode j
  // evolves by R = exp(-2πi dt ωj nj) for up and D_j R D_j† for down.
  function gates(dt, det) {
    const mag = Math.hypot(det, drive), angle = Math.PI * mag * dt / 2;
    const c = Math.cos(angle), z = Math.sin(angle)*det/mag, u = Math.sin(angle)*drive/mag;
    const modes = ds.map((d, j) => {
      const up = complex(q), down = complex(q*q);
      for (let k = 0; k < q; k++) {
        const a = -2*Math.PI*omega[j]*k*dt;
        up.re[k] = Math.cos(a); up.im[k] = Math.sin(a);
        for (let m = 0; m < q; m++) for (let n = 0; n < q; n++) {
          const weight = d[m*q+k] * d[n*q+k];
          down.re[m*q+n] += weight*up.re[k];
          down.im[m*q+n] += weight*up.im[k];
        }
      }
      return {up, down};
    });
    function spinHalf({re, im}) {
      const r = re.length / 2;
      for (let i = 0; i < r; i++) {
        const a = re[i], b = im[i], e = re[i+r], f = im[i+r];
        re[i] = c*a + z*b + u*f; im[i] = c*b - z*a - u*e;
        re[i+r] = c*e - z*f + u*b; im[i+r] = c*f + z*e - u*a;
      }
    }
    return {modes, spinHalf};
  }

  // Householder reduction for tall, purified mode tensors. Compute
  // B = Q R, split the small square R, then apply Q to the kept columns.
  // This avoids squaring the condition number in a Gram-matrix solve.
  function tallSplit(b, rows, cols) {
    const r = complex(cols*cols), {re, im} = b;
    function reflect(k, mat, j) {
      const col = k*rows, pos = j*rows, mr = mat.re, mi = mat.im;
      let a = 0, c = 0;
      for (let i = k; i < rows; i++) {
        a += re[col+i]*mr[pos+i] + im[col+i]*mi[pos+i];
        c += re[col+i]*mi[pos+i] - im[col+i]*mr[pos+i];
      }
      a *= 2; c *= 2;
      for (let i = k; i < rows; i++) {
        mr[pos+i] -= re[col+i]*a - im[col+i]*c;
        mi[pos+i] -= re[col+i]*c + im[col+i]*a;
      }
    }
    for (let k = 0; k < cols; k++) {
      const first = k*rows+k, diag = k*cols+k;
      let len2 = 0;
      for (let i = first; i < (k+1)*rows; i++) len2 += re[i]*re[i]+im[i]*im[i];
      if (len2 === 0) continue;
      const len = Math.sqrt(len2), head = Math.hypot(re[first], im[first]);
      r.re[diag] = -len*(head ? re[first]/head : 1);
      r.im[diag] = -len*(head ? im[first]/head : 0);
      re[first] -= r.re[diag]; im[first] -= r.im[diag];
      const inv = 1/Math.sqrt(2*len*(len+head));
      for (let i = first; i < (k+1)*rows; i++) {
        re[i] *= inv; im[i] *= inv;
      }
      for (let j = k+1; j < cols; j++) {
        reflect(k, b, j);
        r.re[j*cols+k] = re[j*rows+k]; r.im[j*cols+k] = im[j*rows+k];
      }
    }
    const {mode: u, spin, rank} = split(r, cols, cols);
    const mode = complex(rank*rows);
    for (let i = 0; i < rank; i++) {
      mode.re.set(u.re.subarray(i*cols,(i+1)*cols), i*rows);
      mode.im.set(u.im.subarray(i*cols,(i+1)*cols), i*rows);
      for (let k = cols-1; k >= 0; k--) reflect(k, mode, i);
    }
    return {mode, spin, rank};
  }

  // B is column major with rows (physical mode, previous bond) and
  // columns (spin, next bond). Orthogonalize its columns by complex
  // one-sided Jacobi rotations, B V = U Σ. Store V column major too.
  function split({re, im}, rows, cols) {
    const v = complex(cols*cols);
    for (let i = 0; i < cols; i++) v.re[i*cols+i] = 1;
    function rotate(ar, ai, n, p, k, c, sr, si) {
      const left = p*n, right = k*n;
      for (let j = 0; j < n; j++) {
        const i = left+j, h = right+j;
        const a = ar[i], b = ai[i], e = ar[h], f = ai[h];
        ar[i] = c*a - sr*e - si*f; ai[i] = c*b - sr*f + si*e;
        ar[h] = c*e + sr*a - si*b; ai[h] = c*f + sr*b + si*a;
      }
    }
    for (let sweep = 0; ; sweep++) {
      let changed = false;
      for (let p = 0; p < cols; p++) for (let k = p+1; k < cols; k++) {
        let a = 0, b = 0, zr = 0, zi = 0;
        for (let j = 0; j < rows; j++) {
          const i = p*rows+j, h = k*rows+j;
          a += re[i]*re[i]+im[i]*im[i];
          b += re[h]*re[h]+im[h]*im[h];
          zr += re[i]*re[h]+im[i]*im[h];
          zi += re[i]*im[h]-im[i]*re[h];
        }
        const norm2 = zr*zr+zi*zi;
        if (a < 1e-28 || b < 1e-28 || norm2 <= 1e-26*a*b) continue;
        const delta = (b-a)/2;
        const factor = 1/(delta + (delta < 0 ? -1 : 1)*Math.sqrt(delta*delta+norm2));
        const c = 1/Math.sqrt(1+factor*factor*norm2);
        const sr = c*factor*zr, si = c*factor*zi;
        rotate(re, im, rows, p, k, c, sr, si);
        rotate(v.re, v.im, cols, p, k, c, sr, si);
        changed = true;
      }
      if (!changed) break;
      if (sweep > 40) throw new Error('MPS singular value decomposition did not converge.');
    }
    const weights = zeros(cols);
    for (let i = 0; i < re.length; i++) weights[Math.floor(i/rows)] += re[i]**2 + im[i]**2;
    const order = Array.from({length: cols}, (_, i) => i).sort((a,b) => weights[b]-weights[a]);
    let rank = Math.min(rows, cols, bond);
    while (rank > 1 && weights[order[rank-1]] < 1e-26) rank--;
    let kept = 0, lost = 0;
    for (let i = 0; i < rank; i++) kept += weights[order[i]];
    for (let i = rank; i < cols; i++) lost += weights[order[i]];
    if (!(Math.abs(kept + lost - 1) < 1e-8)) throw new Error('MPS normalization failed.');
    result.maxBond = Math.max(result.maxBond, rank);
    result.maxDiscarded = Math.max(result.maxDiscarded, lost);
    result.sumDiscarded += lost;
    // The outgoing mode is isometric; move Σ V† to the spin center.
    const mode = complex(rank*rows), spin = complex(rank*cols);
    for (let i = 0; i < rank; i++) {
      const h = order[i], inv = 1/Math.sqrt(weights[h]), s = Math.sqrt(weights[h]/kept);
      for (let j = 0; j < rows; j++) {
        mode.re[i*rows+j] = re[h*rows+j]*inv; mode.im[i*rows+j] = im[h*rows+j]*inv;
      }
      for (let j = 0; j < cols; j++) {
        spin.re[i*cols+j] = v.re[h*cols+j]*s; spin.im[i*cols+j] = -v.im[h*cols+j]*s;
      }
    }
    return {mode, spin, rank};
  }

  // Contract spin [l,2,b] and canonical mode [b,ancilla,q,r], then
  // apply the controlled rotation to the physical index alone. Each
  // mode's first bond always faces the moving spin in either direction.
  function cross(spin, mode, l, {up, down}, ancilla) {
    const size = q*ancilla;
    const b = spin.re.length/(2*l), r = mode.re.length/(b*size);
    const rows = l*size, out = complex(rows*2*r);
    const tmp = complex(q);
    for (let s = 0; s < 2; s++) for (let i = 0; i < l; i++) for (let j = 0; j < r; j++)
    for (let a0 = 0; a0 < size; a0 += q) {
      for (let n = 0; n < q; n++) {
        let real = 0, imag = 0;
        for (let k = 0; k < b; k++) {
          const a = (2*i+s)*b+k, h = (k*size+a0+n)*r+j;
          real += spin.re[a]*mode.re[h] - spin.im[a]*mode.im[h];
          imag += spin.re[a]*mode.im[h] + spin.im[a]*mode.re[h];
        }
        tmp.re[n] = real; tmp.im[n] = imag;
      }
      for (let m = 0; m < q; m++) {
        const index = (s*r+j)*rows+(a0+m)*l+i;
        if (s === 0) {
          out.re[index] = up.re[m]*tmp.re[m]-up.im[m]*tmp.im[m];
          out.im[index] = up.re[m]*tmp.im[m]+up.im[m]*tmp.re[m];
        } else {
          let real = 0, imag = 0;
          for (let n = 0; n < q; n++) {
            real += down.re[m*q+n]*tmp.re[n] - down.im[m*q+n]*tmp.im[n];
            imag += down.re[m*q+n]*tmp.im[n] + down.im[m*q+n]*tmp.re[n];
          }
          out.re[index] = real; out.im[index] = imag;
        }
      }
    }
    return ancilla > 1 && rows > 8*r ? tallSplit(out, rows, 2*r) : split(out, rows, 2*r);
  }

  // Start in +z. Strang split between the spin term and
  // commuting controlled mode terms. Reverse the sweep every step.
  let center = complex(2); center.re[0] = 1;
  // Thermal purification: |v> = sum_n sqrt(p_n) |n>_ancilla |n>.
  // Fock states need only a one-dimensional ancilla. Keep the discarded
  // initial probability separate from the Schmidt-truncation diagnostics.
  const ancillas = [];
  const modes = omega.map((_, j) => {
    const m = initialModes?.[j];
    if (m?.type === 'thermal' && m.nbar > 0) {
      const ratio = m.nbar/(1+m.nbar), a = complex(q*q);
      let norm = 0;
      for (let n = 0; n < q; n++) norm += ratio**n;
      result.retained *= Math.min(1, norm/(1+m.nbar));
      for (let n = 0; n < q; n++) a.re[n*q+n] = Math.sqrt((ratio**n)/norm);
      ancillas.push(q);
      return a;
    }
    const a = complex(q);
    a.re[m?.type === 'fock' ? m.n : 0] = 1;
    ancillas.push(1);
    return a;
  });
  const total = counts.reduce((x,y) => x+y, 0);
  let start = 0;
  if (onProgress) onProgress(0);
  stages.forEach(({det, duration}, stage) => {
    const steps = counts[stage], unit = gates(duration / steps, det);
    for (let step = 1; step <= steps; step++) {
      unit.spinHalf(center);
      let rank = 1;
      for (let i = 0; i < N; i++) {
        const j = result.steps % 2 === 0 ? i : N-1-i;
        const next = cross(center, modes[j], rank, unit.modes[j], ancillas[j]);
        modes[j] = next.mode; center = next.spin; rank = next.rank;
      }
      // Turn around: [rank,spin,1] -> [1,spin,rank].
      const reversed = complex(2*rank);
      for (let i = 0; i < rank; i++) for (let s = 0; s < 2; s++) {
        reversed.re[s*rank+i] = center.re[2*i+s];
        reversed.im[s*rank+i] = center.im[2*i+s];
      }
      center = reversed;
      unit.spinHalf(center);
      let sz = 0;
      for (let i = 0; i < 2*rank; i++) sz += (i < rank ? 1 : -1)*(center.re[i]**2 + center.im[i]**2);
      result.t.push(start + duration*(step/steps));
      result.stage.push(step === steps && stage < 2 ? stage+1 : stage);
      result.sz.push(sz);
      result.steps++;
      if (onProgress && (result.steps % 4 === 0 || result.steps === total)) onProgress(result.steps / total);
    }
    start += duration;
  });
  return result;
}

if (typeof module !== 'undefined') module.exports = {runMPS};
