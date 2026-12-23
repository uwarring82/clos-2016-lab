'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {run} = require('../lab/engine.js');

// Window-mean checks over the paper's window; they tell UP from DOWN. The N=2 target is an engine value.
for (const [N, nc, target, tolerance, downTarget] of [[1,16,0.01,0.05,-0.42], [2,10,-0.196,0.02,-0.385]]) {
  test(`N=${N}: window mean with engine default and DOWN negative control`, t => {
    const p = require(`../explorer/preset${N}.json`).config;
    const config = {N, nc, omega:p.omega, eta:p.eta, drive:p.drive,
      modes:p.nbar.map(nbar => ({type:'thermal', nbar})),
      stages:Array.from({length:3}, () => ({det:p.drive, duration:13/(3*p.drive)})), samples:1301};
    const mean = result => {
      const values = result.sz.filter((_, i) => result.t[i] >= 1/p.drive && result.t[i] <= 13/p.drive);
      assert.ok(values.length > 0);
      return values.reduce((a,b) => a+b, 0)/values.length;
    };
    const check = value => assert.ok(Math.abs(value-target) <= tolerance, `mean ${value}, target ${target} ± ${tolerance}`);
    const up = mean(run(config));
    check(up);
    const down = mean(run({...config, spin:{theta:Math.PI, phi:0}}));
    assert.ok(Math.abs(down-downTarget) <= 0.01);
    assert.throws(() => check(down), assert.AssertionError);
    t.diagnostic(`UP mean=${up}; DOWN mean=${down}`);
  });
}

test('Mixed one-ion Fig. 2b approximation gives the fluctuation quoted in note 7',()=>{
  const p=require('../page/axial.json')[0];
  const r=run({N:1,nc:16,omega:p.omega,eta:p.eta,drive:p.drive,
    modes:p.nbar.map(nbar=>({type:'thermal',nbar})),
    stages:Array.from({length:3},()=>({det:p.drive,duration:13/(3*p.drive)})),samples:105});
  // Independent diagonalization of the finite Hamiltonian with a padded displacement.
  // This is a numerical target, separate from the experimental value 0.23(2).
  assert.ok(Math.abs(r.spectra[0].deltaWindow-.3076123131)<1e-8);
});
