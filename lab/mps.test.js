const test = require('node:test');
const assert = require('node:assert/strict');
const {runMPS} = require('./mps.js');
const {run} = require('./engine.js');

// Additional preset values from the sandbox, bench/methods/results/n{4,5}.json.
const presets = [null, ...[1,2,3].map(n => require('../explorer/preset' + n + '.json').config), {
  drive: 1.37, omega: [.708,1.226291971758839,1.7065498560049672,2.1600789058742187],
  eta: [.27,.27663055115615964,.17390853751384344,.06591494220213828],
}, {
  drive: 1.58, omega: [.709,1.2280240226397632,1.7101009671289167,2.1658938509645336,2.6026034364619366],
  eta: [.2414953415699776,.26240760778600103,.1869427174925901,.09319938443335742,.029464257873690353],
}];
function config(N) {
  const {omega, eta, drive} = presets[N];
  return {N, omega, eta, drive, stages: [0,.7,-.7].map(det => ({det, duration: 1/drive}))};
}

test('MPS with no recoil follows an analytic detuned Rabi oscillation at every time', () => {
  const c = config(5), d = -.54;
  c.eta = [0,0,0,0,0];
  c.stages = [.3,.64,1.15].map(duration => ({det:d, duration}));
  const progress = [], r = runMPS(c, x => progress.push(x)), w = Math.hypot(d,c.drive);
  assert.equal(r.steps+1, r.sz.length);
  assert.equal(r.sz.length, r.t.length);
  assert.equal(r.maxBond, 1);
  assert.ok(r.sumDiscarded < 1e-20);
  assert.equal(progress[0], 0);
  assert.equal(progress.at(-1), 1);
  assert.ok(progress.every((x,i) => i === 0 || x > progress[i-1]));
  for (const [t, stage] of [[.3,1],[.3+.64,2],[.3+.64+1.15,2]]) {
    assert.equal(r.stage[r.t.indexOf(t)], stage);
  }
  r.t.forEach((t,i) => {
    const exact = (d*d + c.drive**2 * Math.cos(2*Math.PI*w*t)) / w**2;
    assert.ok(Math.abs(exact-r.sz[i]) < 1e-10);
  });
});

// Check convergence under time-step refinement at fixed cutoff and bond.
// The dense lab uses a different finite projection, so compare low-energy
// trajectories with generous cutoffs in both solvers.
function error(c, reference, stepsPerPeriod) {
  const r = runMPS({...c, bond:10, stepsPerPeriod});
  const stride = r.steps/(reference.length-1);
  assert.ok(Number.isInteger(stride));
  return Math.max(...reference.map((x, i) => Math.abs(r.sz[i*stride]-x)));
}
test('MPS agrees with independent dense lab propagation for one and two ions', () => {
  for (const N of [1,2]) {
    const c = {...config(N), nc:9};
    const dense = run({...c, nc:N === 1 ? 12 : 8, modes:c.eta.map(() => ({type:'fock',n:0})), samples:49});
    const coarse = error(c, dense.sz, 48), fine = error(c, dense.sz, 96);
    assert.ok(fine < 7e-4 && fine < .3*coarse, [N, coarse, fine].join(', '));
  }
});

test('MPS agrees with full-state SciPy matrix exponential action for four and five ions', () => {
  // At half-period intervals for the finite-unitary displacement. See MPS.md.
  const checks = {
    4: [1,-.8355931338721141,.48412549364164237,-.840857796195967,-.27125706223080787,.9177680141900583,-.10273921415087128],
    5: [1,-.8563661096297034,.5444460406138635,-.8116820922442004,-.1438688857504094,.8151110586611428,.14453155630723585],
  };
  for (const N of [4,5]) {
    const c = {...config(N), nc:4};
    const coarse = error(c, checks[N], 48), fine = error(c, checks[N], 96);
    assert.ok(fine < 2.5e-4 && fine < .3*coarse, [N, coarse, fine].join(', '));
  }
});

test('MPS reports bond loss and bounds work before allocating tensors', () => {
  const c = config(3);
  const a = runMPS({...c, bond:2}), b = runMPS({...c, bond:8});
  assert.equal(a.maxBond, 2);
  assert.ok(a.sumDiscarded >= a.maxDiscarded && a.maxDiscarded > 1e-6);
  assert.ok(b.maxDiscarded < a.maxDiscarded && b.sumDiscarded < a.sumDiscarded);
  assert.ok(a.sz.every(z => Math.abs(z) <= 1+1e-12));
  for (const bad of [{N:6}, {nc:11}, {nc:2}, {bond:1}, {bond:17}, {stepsPerPeriod:129}, {drive:0},
    {eta:[NaN,0,1]}, {omega:[1]}, {stages:[]}, {stages:c.stages.map(s => ({...s,duration:20}))},
    {spin:{theta:1}}, {modes:c.eta.map(() => ({type:'thermal',nbar:.4}))}]) {
    assert.throws(() => runMPS({...c,...bad}), RangeError);
  }
});

test('MPS works in the same classic worker format as the lab', () => {
  const fs = require('node:fs'), vm = require('node:vm');
  const context = vm.createContext({c:config(1)});
  vm.runInContext(['../explorer/eigen.js','mps.js'].map(file => fs.readFileSync(
    require('node:path').join(__dirname,file), 'utf8')).join('\n'), context);
  assert.deepEqual(Array.from(vm.runInContext('runMPS(c).sz', context)), runMPS(context.c).sz);
});
