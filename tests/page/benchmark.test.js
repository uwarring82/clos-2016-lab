'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {validateBenchmark}=require('../../page/comparison.js');
const cases=require('../../bench/thermal/traces.json');
function record(i=0){
  const {reference:r,referenceHash}=cases[i];
  return {format:'clos-benchmark-v1',referenceHash,method:r.method,settings:{N:r.N},
    elapsedMs:null,peakBytes:null,hardware:null,periods:Array.from({length:625},(_,k)=>k/48),sz:r.sz.slice(),
    uncertainty:r.se?{kind:'pointwise-se',values:r.se.slice()}:null};
}

test('Each benchmark has a distinct reference and accepts a matching external record',()=>{
  cases.forEach((_,i)=>assert.equal(validateBenchmark(record(i),cases),i));
  const edge=record();
  edge.method='🔬'.repeat(80); edge.sz[0]=.99999999;
  edge.uncertainty.kind='absolute-bound';
  assert.equal(validateBenchmark(edge,cases),0);
});

test('Reject stale reference IDs, wrong grids, invalid spin values and malformed uncertainty records',()=>{
  for(const change of [
    r=>r.referenceHash='0'.repeat(64),r=>r.periods.pop(),r=>r.periods[327]+=.01,r=>r.periods[0]=-1e-10,
    r=>r.sz[55]=Infinity,r=>r.sz[0]=-1,r=>r.sz[3]=1.01,r=>r.sz.pop(),r=>r.uncertainty.kind='95%',
    r=>r.uncertainty.values.pop(),r=>r.uncertainty.values[8]=-.1,r=>r.uncertainty.values[8]=null,
    r=>r.settings=[],r=>r.method='   ',r=>r.elapsedMs=-1,r=>r.peakBytes=1.5,r=>r.hardware=42,
    r=>r.format='other',r=>r.extra=true,r=>delete r.settings
  ]){
    const value=record(); change(value);
    assert.throws(()=>validateBenchmark(value,cases),String(change));
  }
});
