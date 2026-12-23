const test = require('node:test');
const assert = require('node:assert/strict');
const {runVector, runThermalVectors} = require('./vector.js');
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

function thermal(N=2) {
  const p=presets[N-1];
  return {...p, draws:4, seed:20261223, nc:3, stepsPerPeriod:48,
    modes:p.nbar.map(nbar=>({type:'thermal',nbar})),
    stages:[0,0,0].map(det=>({det,duration:13/(3*p.drive)}))};
}
const average=values=>values.reduce((s,v)=>s+v,0)/values.length;
const square=x=>x*x;
const variance=values=>{
  const mean=average(values);
  return values.reduce((s,x)=>s+square(x-mean),0)/(values.length-1);
};
const close=(actual,expected,tol=1e-12)=>assert.ok(
  Math.abs(actual-expected)<tol, actual+' disagrees with '+expected);

test('phase draws are reproducible, progressive and use a whole trajectory per draw',()=>{
  const c=thermal(), snapshots=[], progress=[];
  const result=runThermalVectors(c,x=>progress.push(x),x=>snapshots.push(x));
  assert.deepEqual(snapshots.map(x=>x.draws),[2,3,4]);
  assert.deepEqual(result,snapshots.at(-1));
  assert.equal(progress[0],0);
  assert.equal(progress.at(-1),1);
  assert.ok(progress.every((x,i)=>!i || x>progress[i-1]));
  for (const snapshot of snapshots) {
    const {draws}=snapshot;
    assert.deepEqual(snapshot,runThermalVectors({...c,draws}));
    assert.equal(snapshot.steps,624);
    assert.equal(snapshot.seed,c.seed);
    assert.equal(snapshot.t.length,snapshot.steps+1);
    assert.equal(snapshot.sz[0],1);
    assert.equal(snapshot.se[0],0);
    assert.ok(snapshot.se.every(s=>Number.isFinite(s) && s>=0));
    const series=snapshot.sz.filter((_,i)=>i>=48 && i%6===0);
    assert.equal(snapshot.window.count,97);
    close(snapshot.window.mean,average(series));
    close(snapshot.window.sd,Math.sqrt(variance(series)));
    assert.equal(snapshot.window.varianceSE===null,draws===2);
    assert.ok(snapshot.window.sdSE>0);
  }
  assert.notDeepEqual(result.sz,runThermalVectors({...c,seed:0}).sz);
  // One phase per complete tuple, fastest varying mode last. Pin the stream.
  close(runThermalVectors({...c,draws:32}).sz[48],.07858439777621097,1e-10);
  const a=runThermalVectors({...c,seed:0xffffffff,stepCounts:[12,12,12]});
  assert.equal(a.window,null);
  assert.ok(a.retained>0 && a.retained<1);
});

test('thermal vacuum limit and boundary labels match the pure vector and MPS',()=>{
  const c={...thermal(2),stepsPerPeriod:96,stepCounts:[12,13,39],
    stages:config(2).stages,modes:[0,0].map(nbar=>({type:'thermal',nbar}))};
  const r=runThermalVectors(c);
  assert.equal(r.window,null);
  assert.equal(r.retained,1);
  assert.ok(maxDiff(r,runVector(c))<1e-11);
  assert.ok(Math.max(...r.se)<1e-12);
  assert.deepEqual(r.stage,runMPS(c).stage);
  const switched=thermal(1);
  switched.stages[1].det=.5;
  assert.equal(runThermalVectors(switched).window,null);
});

test('trajectory jackknife and variance correction agree with independent pair sums',()=>{
  const source=require('node:fs').readFileSync(__dirname+'/vector.js','utf8');
  const summarize=require('node:vm').runInNewContext(source+'\nphaseWindow');
  const rows=[1,-1,.3,1.3,-.6].map((x,i)=>Array.from(
    {length:97},(_,k)=>x*Math.cos(.3*k)+i*.1*Math.sin(.02*k)));
  function pairVariance(traces) {
    const centered=traces.map(row=>row.map(x=>x-average(row)));
    const cov=[];
    for (let i=0;i<traces.length;i++) for (let j=i+1;j<traces.length;j++)
      cov.push(centered[i].reduce((s,x,k)=>s+x*centered[j][k],0)/96);
    return average(cov);
  }
  const sd=traces=>Math.sqrt(variance(traces[0].map((_,k)=>average(traces.map(row=>row[k])))));
  const jackknife=estimate=>{
    const v=rows.map((_,k)=>estimate(rows.filter((_,i)=>i!==k)));
    return Math.sqrt(variance(v)/v.length)*(v.length-1);
  };
  const window=summarize(rows);
  close(window.sd,sd(rows));
  close(window.correctedVariance,pairVariance(rows));
  close(window.sdSE,jackknife(sd));
  close(window.varianceSE,jackknife(pairVariance));
  // Preserve negative noisy estimates and signal unavailable uncertainty.
  const pair=summarize(rows.slice(0,2));
  assert.ok(pair.correctedVariance<0);
  assert.equal(pair.varianceSE,null);
});

test('finite thermal enumeration calibrates pointwise standard errors and window variance',()=>{
  const c={...thermal(),draws:32};
  const sum=Array(625).fill(0);
  let retained=0;
  // Sum all 4² pure Fock inputs at the same cutoff and time step.
  for (let a=0;a<=c.nc;a++) for (let b=0;b<=c.nc;b++) {
    const modes=[a,b].map(n=>({type:'fock',n}));
    const w=[a,b].reduce((r,n,j)=>r*(c.nbar[j]/(1+c.nbar[j]))**n/(1+c.nbar[j]),1);
    retained+=w;
    runVector({...c,modes}).sz.forEach((v,i)=>{sum[i]+=w*v;});
  }
  const exact=sum.map(x=>x/retained);
  const target=variance(exact.filter((_,i)=>i>=48 && i%6===0));
  const results=Array.from({length:64},(_,i)=>runThermalVectors({...c,seed:c.seed+i}));
  let err=0, predicted=0;
  for (const r of results) {
    close(r.retained,retained);
    for (let i=1;i<exact.length;i++) {
      err+=square(r.sz[i]-exact[i]);
      predicted+=square(r.se[i]);
    }
  }
  // Aggregate scales over fixed independent-seed batches. Time points within
  // a batch are correlated. No simultaneous coverage claim follows.
  assert.ok(Math.abs(Math.sqrt(err/predicted)-1)<.15);
  const corrected=results.map(r=>r.window.correctedVariance);
  const raw=results.map(r=>square(r.window.sd));
  assert.ok(Math.abs(average(corrected)-target)<3*Math.sqrt(variance(corrected)/results.length));
  assert.ok(Math.abs(average(corrected)-target)<Math.abs(average(raw)-target));
});

test('thermal vector limits validate inputs before propagation and allow five modes at cutoff 10',()=>{
  const c=thermal();
  for (const bad of [{seed:undefined},{seed:-1},{seed:1.5},{seed:2**32},{draws:1},{draws:NaN},{draws:129},
    {draws:2.5},{modes:undefined},{modes:[c.modes[0]]},{modes:config(2).modes},{nc:11},
    {modes:[{type:'thermal',nbar:-1},c.modes[0]]},{modes:[c.modes[0],{type:'thermal',nbar:Infinity}]},
    {stepCounts:[1,1,1667]},{stepCounts:[1,,1]},{spin:{theta:Math.PI}}]) {
    assert.throws(()=>runThermalVectors({...c,...bad}),RangeError);
  }
  const hot=thermal(5);
  const r=runThermalVectors({...hot,draws:2,nc:10,stepCounts:[1,1,1]});
  close(r.retained,hot.nbar.reduce((v,n)=>v*(1-(n/(1+n))**11),1));
  assert.equal(r.se.length,4);
  assert.equal(r.window,null);
  assert.ok(r.sz.every(z=>Math.abs(z)<=1.00000001));
});
