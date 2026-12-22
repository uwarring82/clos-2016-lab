// Run with node --test explorer/entanglement.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const script = name => fs.readFileSync(path.join(__dirname, name + '.js'), 'utf8');
const code = ['eigen', 'hermitian', 'solver'].map(script).join('\n');
const { correlations, logNegativity } = vm.runInThisContext(
  '(() => {\n' + code + '\nreturn {correlations, logNegativity}; })()'
);

function close(value, target) {
  assert.ok(Math.abs(value-target) < 1e-10, value + ' vs ' + target);
}

// Each pure path is a list of [basis index, real, imaginary] triples
// with sqrt(weight) folded into the amplitudes.
function examine(dims, paths, fullEntropy) {
  const size = dims.reduce((a,b)=>a*b);
  const a = new Float64Array(size*paths.length);
  const b = new Float64Array(size*paths.length);
  const re = new Float64Array(size*size);
  const im = new Float64Array(size*size);
  paths.forEach((state,k) => {
    for(const [i,x,y=0] of state) {
      a[i*paths.length+k] = x;
      b[i*paths.length+k] = y;
      for(const [j,u,v=0] of state) {
        re[i*size+j] += x*u+y*v;
        im[i*size+j] += y*u-x*v;
      }
    }
  });
  return correlations(re,im,dims,fullEntropy,a,b);
}

const h = Math.SQRT1_2;

test('complex Bell pair has one ebit, including with a spectator', () => {
  const pair = examine([2,2], [[[0,h],[3,0,h]]], 0);
  [pair.ln[0],pair.lnAll,...pair.ef].forEach(v=>close(v,1));
  const spectator = examine([2,3,2], [[[0,h],[7,0,h]]], 0);
  [spectator.ln[1],spectator.lnAll,...spectator.ef].forEach(v=>close(v,1));
  close(spectator.ln[0],0);
  close(spectator.ln[2],0);
});

test('classical records and coherent GHZ have equal pair data but different cuts', () => {
  const ghz = examine([2,2,2], [[[0,h],[7,0,h]]], 0);
  const classical = examine([2,2,2], [[[0,h]],[[7,0,h]]], 1);
  for(const sample of [ghz,classical]) {
    sample.mi.forEach(v=>close(v,1));
    sample.ln.forEach(v=>close(v,0));
  }
  [ghz.lnAll,...ghz.ef].forEach(v=>close(v,1));
  [classical.lnAll,...classical.ef].forEach(v=>close(v,0));
});

test('mode entanglement can exceed one while spin factors out', () => {
  const a = 1/Math.sqrt(3);
  const modes = examine([2,3,3], [[[0,a],[4,0,a],[8,-a]]], 0);
  close(modes.ln[2],Math.log2(3));
  [modes.ln[0],modes.ln[1],modes.lnAll,...modes.ef].forEach(v=>close(v,0));
});

test('nonmaximal pure state has exact E_F distinct from logarithmic negativity', () => {
  const r = examine([2,3], [[[0,0.6],[5,0.8]]], 0);
  close(r.lnAll,Math.log2(1.96));
  r.ef.forEach(v=>close(v,-0.36*Math.log2(0.36)-0.64*Math.log2(0.64)));
});

test('Bell-diagonal mixture tests Chen bound and nonoptimal ensemble upper bound', () => {
  const a = Math.sqrt(0.75/2), b = Math.sqrt(0.25/2);
  const e = -0.75*Math.log2(0.75)-0.25*Math.log2(0.25);
  const mixed = examine([2,2], [[[0,a],[3,a]], [[0,b],[3,-b]]], e);
  const p = (1-Math.sqrt(0.75))/2;
  close(mixed.lnAll,Math.log2(1.5));
  close(mixed.ef[0],-p*Math.log2(p)-(1-p)*Math.log2(1-p));
  close(mixed.ef[1],1);
  assert.ok(mixed.ef[0]>1-e);
});

test('partial transpose rejects an unnormalized state', () => {
  assert.throws(()=>logNegativity(new Float64Array(16),new Float64Array(16),4,2),
                /partial-transpose trace/);
});

test('CLI and browser worker agree including the three new frame fields', () => {
  const config = {...require('./preset2.json').config,nc:3};
  const output = execFileSync(process.execPath,[path.join(__dirname,'compute.js'),'0','60'],
                              {input:JSON.stringify(config),encoding:'utf8'});
  const data = JSON.parse(output);
  const replies = [];
  const self = {postMessage: m=>replies.push(m)};
  vm.runInNewContext(code+'\n'+script('worker'),{self});
  self.onmessage({data:{config}});
  self.onmessage({data:{index:0}});
  self.onmessage({data:{index:60}});
  assert.equal(replies[0].trace.length,config.steps);
  assert.deepEqual(JSON.parse(JSON.stringify(replies.slice(1).map(r=>r.frame))),data.frames);
  const [before,after] = data.frames;
  assert.deepEqual(before.ln,[0,0,0]);
  assert.deepEqual(before.ef,[0,0]);
  assert.equal(before.lnAll,0);
  assert.ok(after.lnAll>0 && after.ef[0]>0 && after.ef[0]<=after.ef[1]);
});
