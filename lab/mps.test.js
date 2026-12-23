const test = require('node:test');
const assert = require('node:assert/strict');
const {runMPS} = require('./mps.js');
const {runVector} = require('./vector.js');
const {run} = require('./engine.js');

const chains = require('../page/axial.json');
// Historical tests use the same inputs as tools/vacuum_reference.py.
function config(N) {
  const {omega, eta, drive} = chains[N-1].equal;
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
    {spin:{theta:1}}, {modes:c.eta.map(() => ({type:'thermal',nbar:-.4}))},
    {modes:c.eta.map(() => ({type:'fock',n:7}))}, {modes:[{type:'thermal',nbar:1}]},
    {stepCounts:[1,2]}, {stepCounts:[1,2,0]}, {stepCounts:[1,2,1.1]}, {stepCounts:[1000,1,1000]}]) {
    assert.throws(() => runMPS({...c,...bad}), RangeError);
  }
});

test('MPS and vector solvers work together in the lab classic worker', () => {
  const fs = require('node:fs'), vm = require('node:vm');
  const context = vm.createContext({c:config(1)});
  vm.runInContext(['../explorer/eigen.js','mps.js','vector.js'].map(file => fs.readFileSync(
    require('node:path').join(__dirname,file), 'utf8')).join('\n'), context);
  assert.deepEqual(Array.from(vm.runInContext('runMPS(c).sz', context)), runMPS(context.c).sz);
  assert.deepEqual(Array.from(vm.runInContext('runVector(c).sz', context)), runVector(context.c).sz);
});

// The 0.2.0 equal-mass parameters and three equal signed stages in issue #1.
test('vacuum regression at cutoff 6 over three and thirteen drive periods', () => {
  const refs = {
    4: {
      short: [1, -.8355931961, .4841254973, -.8408609383, -.2712591518, .9177946917, -.1027537416],
      long: [.48412550, .06129120, -.14699847, .22887835, -.62966266, -.62879335, -.66807960,
             -.68748649, .21811388, .81362475, .70523057, .65397500, .51830816],
    },
    5: {
      short: [1, -.8563661270, .5444458275, -.8116809329, -.1438716197, .8151191427, .1445345527],
      long: [.54444583, .15589750, .22004594, .35445589, .37804623, .24138107, .22557977,
             -.30562022, .39731952, .67234197, .67843590, .71788825, .50512480],
    },
  };
  for (const N of [4,5]) {
    const c = config(N);
    const fine = runMPS(c), coarse = runMPS({...c, stepsPerPeriod:48});
    assert.equal(fine.steps, 288);
    assert.equal(fine.maxBond, 10);
    assert.equal(fine.retained, 1);
    refs[N].short.forEach((v,i) => {
      const z = fine.sz[i*48];
      assert.ok(Math.abs(v-z)<2.3e-4);
      assert.ok(Math.abs(v-(4*z-coarse.sz[i*24])/3)<6e-7);
    });
    const long = runMPS({...c,stages:c.stages.map(s => ({...s,duration:13/(3*c.drive)}))});
    assert.equal(long.steps, 1248);
    refs[N].long.forEach((v,i) => {
      assert.ok(Math.abs(long.sz[(i+1)*96]-v)<(N===4 ? 5.6e-4 : 9.5e-4));
    });
  }
});

test('thermal purification matches the explicit finite Fock mixture at full rank', () => {
  const c = {...config(2), nc:3, bond:16, stepCounts:[5,9,13]};
  const means = [.7,2.3];
  const r = runMPS({...c, modes:means.map(nbar => ({type:'thermal',nbar}))});
  assert.equal(r.steps,27);
  const average = r.t.map(() => 0);
  const prob = (j,n) => (means[j]/(1+means[j]))**n/(1+means[j]);
  let kept = 0;
  for (let i=0; i<=c.nc; i++) for (let j=0; j<=c.nc; j++) {
    const p = prob(0,i)*prob(1,j);
    const fock = runVector({...c,modes:[i,j].map(n => ({type:'fock',n}))});
    kept += p;
    fock.sz.forEach((z,k) => { average[k] += p*z; });
  }
  assert.ok(Math.abs(kept-r.retained)<1e-14);
  assert.ok(r.sumDiscarded<1e-20);
  r.sz.forEach((z,k) => assert.ok(Math.abs(z-average[k]/kept)<1e-10));
});

test('cold thermal mixed-isotope traces approach the dense result for one and two ions', () => {
  for (const p of chains.slice(0,2)) {
    const c = {...p, nc:7, bond:16, samples:25,
      modes:[.2,.35].slice(0,p.N).map(nbar=>({type:'thermal',nbar})),
      stages:[0,.7,-.7].map(det => ({det,duration:.25/p.drive}))};
    const ed = run(c);
    function diff(stepsPerPeriod) {
      const r = runMPS({...c, stepsPerPeriod});
      assert.ok(Math.abs(r.retained-ed.retained.value)<1e-13);
      return Math.max(...ed.sz.map((z,i) => Math.abs(z-r.sz[i*stepsPerPeriod/32])));
    }
    const coarse = diff(32), fine = diff(96);
    assert.ok(fine<3e-4 && fine<.15*coarse, [p.N,coarse,fine].join(', '));
  }
});

test('thermal browser settings retain the predicted initial weights for N=4,5', () => {
  for (const p of chains.slice(3)) {
    const c = {...p, nc:10, bond:12, stepsPerPeriod:48,
      modes:p.nbar.map(nbar => ({type:'thermal',nbar})),
      stages:[0,0,0].map(det => ({det, duration:.1/p.drive}))};
    const r = runMPS(c);
    const expected = p.nbar.reduce((v,n) => v*(1-(n/(1+n))**(c.nc+1)),1);
    assert.ok(Math.abs(r.retained-expected)<1e-14);
    assert.ok(r.sz.every(z=>Math.abs(z)<=1+1e-12));
    assert.ok(r.sz.at(-1)<.25);
  }
});
