const test=require('node:test');
const assert=require('node:assert/strict');
const {run}=require('./engine.js');
const config=(changes={})=>({
  N:1,nc:16,omega:[.724],eta:[.54],drive:.73,modes:[{type:'thermal',nbar:.8}],
  stages:[0,.7,-.7].map((det,i)=>({det,duration:.3+.1*i})),samples:11,...changes
});
const sum=a=>a.reduce((s,x)=>s+x,0);
const mean=s=>sum(s.energy.map((e,i)=>e*s.weight[i]));
function close(a,b,tol=1e-11){
  assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`);
}

test('one-ion signed detunings agree with independent diagonalization',()=>{
  // Reference generated with scipy.linalg.expm(i*eta*(a+a†)) on 47 levels,
  // projected to 17, and numpy.linalg.eigh on the complex 34×34 Hamiltonian.
  // Columns: E/h at peak population, population, strongest positive gap,
  // its power, and total non-DC power before dropping any lines.
  const expected=[
    [-.338989040268318,.275151809325304,.532587245787676,.054301016777282,.089216079240013],
    [ .566061775000833,.353287345843812,.391778500102634,.039996549905677,.078474141287821],
    [-.490427606692122,.479004101431557,1.056489381692956,.016911922505179,.027019809364010]
  ];
  const c=config(), r=run(c);
  assert.equal(r.spectra.length,3);
  r.spectra.forEach((s,i)=>{
    for(const a of Object.values(s))assert.ok(Array.isArray(a)&&a.every(Number.isFinite));
    assert.equal(s.energy.length,34);
    assert.equal(s.weight.length,34);
    assert.equal(s.frequency.length,s.power.length);
    assert.ok(s.frequency.every((f,k)=>f>0&&(!k||f>s.frequency[k-1])));
    assert.ok(s.power.every(x=>x>0));
    assert.ok(s.weight.every(x=>x>=0&&x<=1));
    close(sum(s.weight),1);
    close(mean(s),.579187320996344+c.stages[i].det/2);
    const peak=s.weight.indexOf(Math.max(...s.weight));
    const line=s.power.indexOf(Math.max(...s.power));
    const [e,w,f,p,total]=expected[i];
    close(s.energy[peak],e);close(s.weight[peak],w);
    close(s.frequency[line],f);close(s.power[line],p);
    const fraction=sum(s.power)/total;
    assert.ok(fraction>=1-1e-8-1e-12&&fraction<=1+1e-12);
  });
  close(mean(r.spectra[0]),r.stageEnergy[0]);
  // The sequence changes the state. Only the comparison restarts at t=0.
  assert.ok(Math.abs(mean(r.spectra[1])-r.stageEnergy[r.stage.indexOf(1)])>.01);
});

test('uncoupled thermal ladder adds equal gaps coherently, including spin phase',()=>{
  for(const theta of [0,Math.PI/2]){
    const c=config({eta:[0],spin:{theta,phi:Math.PI/2}});
    run(c).spectra.forEach((s,i)=>{
      const gap=Math.hypot(c.drive,c.stages[i].det);
      assert.equal(s.frequency.length,1);
      close(s.frequency[0],gap);
      // +z gives a cosine of amplitude (Ω/gap)², +y a sine of amplitude Ω/gap.
      close(s.power[0],.5*(c.drive/gap)**(theta===0?4:2));
    });
  }
});

test('spectra ignore switch times, stage order and the sampling grid',()=>{
  const c=config({N:2,nc:3,omega:[.707,1.22456],eta:[.38,.29],
    spin:{theta:1.1,phi:-.6},modes:[{type:'coherent',abs:.7,arg:.3},{type:'fock',n:1}]});
  const a=run(c).spectra;
  const b=run({...c,samples:17,stages:c.stages.slice().reverse().map(s=>({...s,duration:1}))}).spectra.reverse();
  a.forEach((s,i)=>{
    for(const key of ['energy','weight','frequency','power']){
      assert.equal(s[key].length,b[i][key].length);
      s[key].forEach((x,j)=>close(x,b[i][key][j]));
    }
  });
});

test('constant spin-z signal has no positive-frequency lines',()=>{
  for(const s of run(config({drive:0})).spectra){
    assert.deepEqual(s.frequency,[]);
    assert.deepEqual(s.power,[]);
    close(sum(s.weight),1);
  }
});
