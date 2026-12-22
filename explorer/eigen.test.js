// Run with node --test explorer/eigen.test.js
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const script = fs.readFileSync(path.join(__dirname, "eigen.js"), "utf8");
const solve = vm.runInNewContext(script + "\neigen");

function verify(a, n) {
  const x = Float64Array.from(a);
  const input = x.slice();
  const { values, vectors: v } = solve(input, n);
  assert.equal(v, input);
  const check = solve(x.slice(), n, false);
  assert.equal(check.vectors, null);
  assert.deepEqual(check.values, values);
  const magnitude = x.reduce((m, t) => Math.max(m, Math.abs(t)), 0) || 1;
  const tol = 32 * n * Number.EPSILON;
  for (let j = 0; j < n; j++) {
    if (j) assert.ok(values[j] >= values[j-1], "unordered spectrum");
    for (let i = 0; i < n; i++) {
      let dot = 0, residual = -v[i*n+j]*(values[j]/magnitude);
      for (let k = 0; k < n; k++) {
        dot += v[k*n+i]*v[k*n+j];
        residual += (x[i*n+k]/magnitude)*v[k*n+j];
      }
      assert.ok(Math.abs(dot - Number(i === j)) < tol, "orthonormality failed");
      assert.ok(Math.abs(residual) < tol, "eigenvector residual too large");
    }
  }
  return values;
}

test("singletons, zero matrices, repeated eigenvalues and split blocks", () => {
  verify([3], 1);
  verify(new Float64Array(64), 8);
  const w = verify([2, 1, 0, 0, 1, 2, 0, 0, 0, 0, 2, -1, 0, 0, -1, 2], 4);
  assert.deepEqual(Array.from(w), [1, 1, 3, 3]);
});

test("dense indefinite matrices over widely separated scales", () => {
  const n = 64;
  const a = new Float64Array(n*n);
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) a[i*n+j] = a[j*n+i] = Math.sin(i + j*j + i*j);
  }
  for (const scale of [1e-200, 1, 1e200]) verify(a.map(x => x*scale), n);
});

test("real embedding of a complex density matrix doubles each eigenvalue", () => {
  // rho = [[0.5, 0.3 + 0.4i], [0.3 - 0.4i, 0.5]] is rank one.
  const w = verify([0.5, 0.3, 0, -0.4,
                    0.3, 0.5, 0.4, 0,
                    0, 0.4, 0.5, 0.3,
                    -0.4, 0, 0.3, 0.5], 4);
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(w[i] - Number(i >= 2)) < 1e-14);
});

test("malformed and non-finite upper triangles are rejected", () => {
  assert.throws(() => solve(new Float64Array(0), 0), /square/);
  assert.throws(() => solve(new Float64Array(5), 2), /square/);
  assert.throws(() => solve(Float64Array.of(1, NaN, 0, 1), 2), /Non-finite/);
});
