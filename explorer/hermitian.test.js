// Run with node --test explorer/hermitian.test.js
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const scripts = ["eigen", "hermitian"].map(name =>
  fs.readFileSync(path.join(__dirname, name + ".js"), "utf8"));
const { real, complex } = vm.runInThisContext(
  "(() => {\n" + scripts.join("\n") +
  "\nreturn {real:eigen, complex:hermitianValues}; })()"
);

test("Hermitian values match the doubled real embedding with complex phases", () => {
  for (const n of [1, 2, 3, 5, 23]) {
    const m = 2*n, re = new Float64Array(n*n), im = new Float64Array(n*n);
    const h = new Float64Array(m*m);
    for (let i = 0; i < n; i++) for (let j = i; j < n; j++) {
      const x = re[i*n+j] = Math.sin(i + j*j + i*j);
      const y = im[i*n+j] = i === j ? 0 : Math.cos(i*i + j);
      h[i*m+j] = h[(i+n)*m+j+n] = x;
      h[i*m+j+n] = -y;
      h[j*m+i+n] = y;
    }
    const w = real(h, m, false).values;
    for (const scale of [1e-200, 1, 1e200]) {
      const v = complex(re.map(x => x*scale), im.map(x => x*scale), n);
      for (let j = 0; j < m; j++) {
        assert.ok(Math.abs(v[j >> 1]/scale - w[j]) < 2e-13);
      }
    }
  }
});

test("zero leading element and an imaginary coupling", () => {
  const re = new Float64Array(9);
  const im = new Float64Array(9);
  im[2] = 1;
  const w = complex(re, im, 3);
  assert.deepEqual(Array.from(w), [-1, 0, 1]);
});

test("resolves the occupied spectrum of a 441-dimensional thermal marginal", () => {
  // Dense test of the two-mode nc=20 size. A Fourier change of basis
  // on a geometric distribution gives an analytic matrix via a finite
  // geometric sum. Most of the tail lies below machine precision.
  const n = 441, q = 0.5;
  const re = new Float64Array(n*n), im = new Float64Array(n*n);
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) {
    const angle = 2*Math.PI*(i-j)/n;
    const x = 1-q*Math.cos(angle), y = q*Math.sin(angle);
    const factor = (1-q)/(n*(x*x+y*y));
    re[i*n+j] = x*factor;
    im[i*n+j] = y*factor;
  }
  const w = complex(re, im, n);
  for (let j = 0; j < n; j++) {
    const expected = (1-q)*q**j / (1-q**n);
    assert.ok(Math.abs(w[n-1-j] - expected) < 1e-13);
  }
  assert.ok(Math.abs(w.reduce((a,b) => a+b, 0) - 1) < 1e-13);
});
