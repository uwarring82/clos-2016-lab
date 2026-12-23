const test = require('node:test');
const assert = require('node:assert/strict');
const {runVector} = require('./vector.js');
const {runMPS} = require('./mps.js');
const presets = require('../page/axial.json');

function config(N, n=0) {
  const p = presets[N-1];
  return {...p, modes:p.eta.map(() => ({type:'fock',n})),
    stages:[0,.7,-.7].map(det=>({det,duration:1/p.drive}))};
}
function maxDiff(a, b) {
  assert.deepEqual(a.t,b.t);
  return Math.max(...a.sz.map((z,i) => Math.abs(z-b.sz[i])));
}

test('uncompressed complex Fock gates match the two-ion full-rank MPS on a nonuniform grid', () => {
  const c={...config(2),nc:6,bond:16,stepCounts:[12,13,39]};
  c.modes[0].n=2; c.modes[1].n=4;
  c.stages[2].duration=1.6;
  const progress=[], vector=runVector(c,f=>progress.push(f));
  assert.equal(vector.t.length,65);
  assert.equal(progress[0],0);
  assert.equal(progress.at(-1),1);
  assert.ok(progress.every((x,i)=>i===0||x>progress[i-1]));
  assert.ok(maxDiff(vector,runMPS(c))<1e-10);
});

test('same-gate reference separates compression changes for excited and vacuum chains', () => {
  for (const N of [4,5]) {
    const c={...config(N), nc:4, stepsPerPeriod:48};
    const vector=runVector(c);
    assert.ok(maxDiff(vector,runMPS({...c,bond:16}))<1e-7);
    const excited={...c,modes:c.eta.map(()=>({type:'fock',n:1}))};
    const other=runVector(excited);
    const compressed=maxDiff(other,runMPS({...excited,bond:4}));
    const larger=maxDiff(other,runMPS({...excited,bond:12}));
    assert.ok(compressed>1e-3 && larger<compressed);
  }
});

test('uncompressed check enforces finite work limits and rejects thermal mixtures', () => {
  const c=config(4);
  for (const bad of [{N:0},{nc:7},{nc:2},{modes:[{type:'fock',n:0}]},{modes:c.eta.map(()=>({type:'thermal',nbar:.01}))},
      {spin:{theta:.1}},{stepsPerPeriod:1},{stepCounts:[2,2,2000]},{stages:c.stages.map(s=>({...s,duration:10}))}]) {
    assert.throws(()=>runVector({...c,...bad}),RangeError);
  }
});
