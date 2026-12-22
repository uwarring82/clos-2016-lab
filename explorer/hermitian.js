// Ascending eigenvalues of a complex Hermitian matrix, for entropies.
// Both row-major inputs are overwritten. Only their upper triangles are
// required and the diagonal is real. Uses eigen.js for the final QR step.
function hermitianValues(re, im, n) {
  if (!Number.isInteger(n) || n < 1 || re.length !== n*n || im.length !== n*n) {
    throw new RangeError("Expected square real and imaginary parts");
  }
  let peak = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      const ij = i*n+j;
      peak = Math.max(peak, Math.abs(re[ij]), Math.abs(im[ij]));
    }
  }
  if (!Number.isFinite(peak)) throw new RangeError("Non-finite Hermitian matrix");
  const scale = peak > 1e100 || (peak !== 0 && peak < 1e-100) ? peak : 1;
  if (scale !== 1) {
    for (let i = 0; i < n; i++) for (let j = i; j < n; j++) {
      re[i*n+j] /= scale;
      im[i*n+j] /= scale;
    }
  }

  const vr = new Float64Array(n), vi = new Float64Array(n);
  const wr = new Float64Array(n), wi = new Float64Array(n);
  for (let k = 0; k < n-1; k++) {
    const row = k*n, p = k+1;
    let largest = 0;
    for (let j = p+1; j < n; j++) {
      largest = Math.max(largest, Math.abs(re[row+j]), Math.abs(im[row+j]));
    }
    const xr = re[row+p], xi = -im[row+p];
    if (largest === 0) {
      re[row+p] = Math.hypot(xr, xi);
      continue;
    }

    // Column x below the diagonal is the conjugate of the stored row.
    // The reflector I - tau v v* uses v = x / norm(x) + phase(x_1) e_1.
    largest = Math.max(largest, Math.abs(xr), Math.abs(xi));
    let norm2 = 0;
    for (let j = p; j < n; j++) {
      const r = re[row+j]/largest, s = -im[row+j]/largest;
      vr[j] = r;
      vi[j] = s;
      norm2 += r*r + s*s;
    }
    const norm = Math.sqrt(norm2), first = Math.hypot(xr, xi);
    const tau = 1 / (1 + (first / largest) / norm);
    for (let j = p; j < n; j++) {
      vr[j] /= norm;
      vi[j] /= norm;
    }
    vr[p] += first === 0 ? 1 : xr/first;
    vi[p] += first === 0 ? 0 : xi/first;

    // Apply the Hermitian rank-two update A <- A - v w* - w v*
    // with w = tau A v - 0.5 tau^2 (v* A v) v.
    wr.fill(0, p);
    wi.fill(0, p);
    let quadratic = 0;
    for (let i = p; i < n; i++) {
      const base = i*n, r = vr[i], s = vi[i];
      let real = wr[i] + re[base+i]*r, imag = wi[i] + re[base+i]*s;
      for (let j = i+1; j < n; j++) {
        const a = re[base+j], b = im[base+j];
        real += a*vr[j] - b*vi[j];
        imag += a*vi[j] + b*vr[j];
        wr[j] += a*r + b*s;
        wi[j] += a*s - b*r;
      }
      wr[i] = tau*real;
      wi[i] = tau*imag;
      quadratic += wr[i]*r + wi[i]*s;
    }
    const correction = 0.5*tau*quadratic;
    for (let j = p; j < n; j++) {
      wr[j] -= correction*vr[j];
      wi[j] -= correction*vi[j];
    }
    for (let i = p; i < n; i++) {
      const base = i*n, a = vr[i], b = vi[i], c = wr[i], d = wi[i];
      re[base+i] -= 2*(a*c + b*d);
      for (let j = i+1; j < n; j++) {
        re[base+j] -= a*wr[j] + b*wi[j] + c*vr[j] + d*vi[j];
        im[base+j] -= b*wr[j] - a*wi[j] + d*vr[j] - c*vi[j];
      }
    }

    // Diagonal rephasing makes every tridiagonal off-diagonal entry real
    // and nonnegative. Only its magnitude is needed for the spectrum.
    re[row+p] = largest*norm;
    re.fill(0, row+p+1, row+n);
  }
  const values = eigen(re, n, false).values;
  if (scale !== 1) for (let j = 0; j < n; j++) values[j] *= scale;
  return values;
}
