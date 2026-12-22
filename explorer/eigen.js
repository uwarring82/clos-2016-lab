// Real symmetric eigenproblem for the offline explorer. Only the upper
// triangle is read. The input is work space and must be writable.
// Returns ascending values and (optionally) eigenvectors as columns of a
// row-major matrix. The vectors alias a. No dependency on a linear algebra
// library or on the browser environment.
function eigen(a, n, vectors = true) {
  if (!Number.isInteger(n) || n < 1 || a.length !== n * n) {
    throw new RangeError("Expected a nonempty square matrix");
  }
  const d = new Float64Array(n);
  const e = new Float64Array(n - 1);
  const work = new Float64Array(n);
  const rows = vectors ? new Float64Array(n * n) : null;

  // Keep the QR rotations away from overflow and underflow. Leave matrices
  // near unit scale alone, including density operators with tiny entries.
  let peak = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) peak = Math.max(peak, Math.abs(a[i*n+j]));
  }
  if (!Number.isFinite(peak)) throw new RangeError("Non-finite matrix");
  const scale = peak > 1e100 || (peak !== 0 && peak < 1e-100) ? peak : 1;
  if (scale !== 1) {
    for (let i = 0; i < n; i++) {
      for (let j = i; j < n; j++) a[i*n+j] /= scale;
    }
  }

  // Reduce A to tridiagonal form T = Q^T A Q. Keep the reflector v in
  // row k and its coefficient tau in the vacated diagonal position.
  for (let k = 0; k < n; k++) {
    const row = k*n, p = k + 1;
    d[k] = a[row+k];
    if (p === n) break;
    const first = a[row+p];
    let largest = 0;
    for (let j = p + 1; j < n; j++) largest = Math.max(largest, Math.abs(a[row+j]));
    if (largest === 0) {
      e[k] = first;
      a[row+k] = 0;
      continue;
    }
    largest = Math.max(largest, Math.abs(first));
    let norm2 = 0;
    for (let j = p; j < n; j++) {
      const t = a[row+j] / largest;
      norm2 += t*t;
    }
    const sign = first < 0 ? -1 : 1;
    const norm = Math.sqrt(norm2);
    e[k] = -sign * largest * norm;
    for (let j = p; j < n; j++) a[row+j] = (a[row+j] / largest) / norm;
    a[row+p] += sign;
    const tau = 1 / Math.abs(a[row+p]);
    a[row+k] = tau;

    // Symmetric rank-two update H A H = A - v w^T - w v^T, where
    // H = I - tau v v^T and w = tau A v - (tau^2/2)(v^T A v) v.
    work.fill(0, p);
    let quadratic = 0;
    for (let i = p; i < n; i++) {
      const base = i*n;
      const vi = a[row+i];
      let sum = work[i] + a[base+i]*vi;
      for (let j = i + 1; j < n; j++) {
        const x = a[base+j];
        sum += x*a[row+j];
        work[j] += x*vi;
      }
      work[i] = tau*sum;
      quadratic += work[i]*vi;
    }
    const correction = 0.5*tau*quadratic;
    for (let j = p; j < n; j++) work[j] -= correction*a[row+j];
    for (let i = p; i < n; i++) {
      const base = i*n, vi = a[row+i], wi = work[i];
      for (let j = i; j < n; j++) a[base+j] -= vi*work[j] + wi*a[row+j];
    }
  }

  // Store Q^T so that each rotation of the eigenvectors touches two
  // contiguous rows. Skip all of this work for eigenvalues alone.
  if (rows) {
    for (let i = 0; i < n; i++) rows[i*n+i] = 1;
    for (let k = n - 3; k >= 0; k--) {
      const row = k*n, tau = a[row+k];
      if (!tau) continue;
      for (let i = k + 1; i < n; i++) {
        const base = i*n;
        let dot = 0;
        for (let j = k + 1; j < n; j++) dot += rows[base+j]*a[row+j];
        dot *= tau;
        for (let j = k + 1; j < n; j++) rows[base+j] -= dot*a[row+j];
      }
    }
  }
  function rotate(i, c, s) {
    const p = i*n, q = p+n;
    for (let j = 0; j < n; j++) {
      const x = rows[p+j], y = rows[q+j];
      rows[p+j] = c*x + s*y;
      rows[q+j] = c*y - s*x;
    }
  }

  // Implicit QR on the trailing unreduced block. Chase one off-band
  // element down the tridiagonal with adjacent Givens rotations.
  // Near a rank-deficient density matrix, both local diagonal entries can
  // be much smaller than the backward error of tridiagonalization. Bound
  // deflation by the input scale as well as by the local diagonal entries.
  const floor = Math.max(Number.MIN_VALUE, Number.EPSILON*(peak/scale));
  let last = n - 1, iterations = 0;
  while (last > 0) {
    let start = last;
    while (start > 0) {
      const size = Math.abs(d[start-1]) + Math.abs(d[start]);
      if (Math.abs(e[start-1]) <= Math.max(floor, Number.EPSILON*size)) {
        e[start-1] = 0;
        break;
      }
      start--;
    }
    if (start === last) {
      last--;
      iterations = 0;
      continue;
    }
    if (++iterations > 100) throw new Error("Symmetric QR failed to converge");

    const delta = 0.5*(d[last-1] - d[last]), off = e[last-1];
    // Choose the eigenvalue of the bottom 2x2 closest to d[last]
    // (Wilkinson shift). The small rotation tangent also solves 2x2.
    const tangent = off / (delta + (delta < 0 ? -1 : 1)*Math.hypot(delta, off));
    const shift = d[last] - tangent*off;
    if (start === last-1) {
      d[start] += tangent*off;
      d[last] = shift;
      e[start] = 0;
      if (rows) {
        const c = 1 / Math.sqrt(1 + tangent*tangent);
        rotate(start, c, c*tangent);
      }
      continue;
    }

    let x = d[start] - shift, y = e[start];
    for (let i = start; i < last; i++) {
      const radius = Math.hypot(x, y);
      const c = radius === 0 ? 1 : x/radius;
      const s = radius === 0 ? 0 : y/radius;
      if (i !== start) e[i-1] = radius;
      const gap = d[i+1] - d[i];
      const change = s*(2*c*e[i] + s*gap);
      d[i] += change;
      d[i+1] -= change;
      e[i] = (c*c - s*s)*e[i] + c*s*gap;
      if (rows) rotate(i, c, s);
      if (i < last-1) {
        x = e[i];
        y = s*e[i+1];
        e[i+1] *= c;
      }
    }
  }

  if (!rows) {
    d.sort();
    if (scale !== 1) for (let i = 0; i < n; i++) d[i] *= scale;
    return {values: d, vectors: null};
  }
  const order = Array.from({length: n}, (_, i) => i).sort((i, j) => d[i] - d[j]);
  for (let j = 0; j < n; j++) {
    const src = order[j];
    work[j] = scale*d[src];
    for (let i = 0; i < n; i++) a[i*n+j] = rows[src*n+i];
  }
  return {values: work, vectors: a};
}
