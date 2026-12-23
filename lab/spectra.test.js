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
    for(const a of [s.energy,s.weight,s.frequency,s.power])assert.ok(Array.isArray(a)&&a.every(Number.isFinite));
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
    close(s.deltaInfinity**2,total);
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
      close(s.deltaInfinity,Math.sqrt(s.power[0]));
      close(s.meanInfinity,theta===0?(c.stages[i].det/gap)**2:0);
      const values=Array.from({length:97},(_,k)=>{
        const phase=2*Math.PI*gap*(1+k/8)/c.drive;
        return theta===0?(c.stages[i].det/gap)**2+(c.drive/gap)**2*Math.cos(phase):c.drive/gap*Math.sin(phase);
      });
      close(s.meanWindow,sum(values)/97);
      // Independent uncoupled energies: omega*n ± gap/2, z = ±det/gap.
      const probabilities=Array.from({length:c.nc+1},(_,n)=>(.8/1.8)**n);
      const norm=sum(probabilities), occupation=sum(probabilities.map((p,n)=>n*p))/norm;
      const motionVariance=sum(probabilities.map((p,n)=>(n-occupation)**2*p))/norm;
      const spinEnergy=c.stages[i].det*Math.cos(theta)/2;
      const E=c.omega[0]*occupation+spinEnergy;
      const variance=c.omega[0]**2*motionVariance+gap**2/4-spinEnergy**2;
      const levels=probabilities.flatMap((_,n)=>[-1,1].map(sign=>({
        log:-4*(c.omega[0]*n+sign*gap/2-E)**2/variance,z:sign*c.stages[i].det/gap
      })));
      const shift=Math.max(...levels.map(x=>x.log));
      const thermal=sum(levels.map(x=>Math.exp(x.log-shift)*x.z))/sum(levels.map(x=>Math.exp(x.log-shift)));
      close(s.microcanonical,thermal);
    });
  }
});

test('spectra ignore switch times, stage order and the sampling grid',()=>{
  const c=config({N:2,nc:3,omega:[.707,1.22456],eta:[.38,.29],
    spin:{theta:1.1,phi:-.6},modes:[{type:'coherent',abs:.7,arg:.3},{type:'fock',n:1}]});
  const a=run(c).spectra;
  const b=run({...c,samples:17,stages:c.stages.slice().reverse().map(s=>({...s,duration:1}))}).spectra.reverse();
  a.forEach((s,i)=>{
    for(const key of ['deltaInfinity','deltaWindow','dEff','dMix','meanInfinity','meanWindow','microcanonical'])close(s[key],b[i][key]);
    close(s.dEff,s.dMix); // single pure component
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
    assert.equal(s.deltaInfinity,0);
    assert.equal(s.deltaWindow,null);
    assert.equal(s.meanWindow,null);
    close(s.meanInfinity,1);
    close(sum(s.weight),1);
  }
});

test('withhold basis-dependent participation numbers for degenerate spin pairs',()=>{
  const [zero,positive]=run(config({drive:0})).spectra;
  assert.equal(zero.dEff,null);
  assert.equal(zero.dMix,null);
  close(positive.dEff,1);
  assert.ok(positive.dMix>1);
});

test('fluctuation and participation metrics for legacy thermal and coherent preparations',()=>{
  // Independent NumPy/SciPy diagonalization in the complex physical basis.
  // Columns D_eff, D_mix, sample SD at (1+k/8) periods, infinite-time SD.
  const p=require('../explorer/preset2.json').config;
  const thermal=p.nbar.map(nbar=>({type:'thermal',nbar}));
  const check=(extra,expected)=>{
    const c=config({N:2,eta:p.eta,omega:p.omega,drive:p.drive,...extra});
    run(c).spectra.forEach((s,i)=>{
      const actual=[s.dEff,s.dMix,s.deltaWindow,s.deltaInfinity];
      actual.forEach((value,k)=>close(value,expected[i][k],2e-10));
      close(s.dMix,1/sum(s.weight.map(x=>x*x)));
      assert.ok(s.dEff<s.dMix);
    });
  };
  check({nc:10,modes:thermal},[
    [3.661328875335,11.379013794013,.198513026550,.193530316887],
    [4.519254946919,14.315303374875,.130141140142,.140126231586],
    [2.977799634594, 7.544209879705,.098231947472,.105974900993]
  ]);
  check({nc:3,modes:[thermal[0],{type:'coherent',abs:.7,arg:.3}],spin:{theta:1.1,phi:-.6}},[
    [7.246828429144,10.039338631372,.275850404064,.215610647940],
    [7.919077757547,10.743951988615,.179463267261,.210010217911],
    [7.236729232347, 9.734981814465,.241745704823,.214048571253]
  ]);
});

test('fixed-detuning window uses the same sample SD as a run without switching',()=>{
  const drive=.73;
  const c=config({drive,samples:105,nc:5,stages:[4,4,5].map(periods=>({det:.27,duration:periods/drive}))});
  const r=run(c), window=r.sz.slice(8);
  assert.equal(window.length,97);
  const mean=sum(window)/window.length;
  const sd=Math.sqrt(sum(window.map(x=>(x-mean)**2))/(window.length-1));
  for(const s of r.spectra){close(s.deltaWindow,sd);close(s.meanWindow,mean);}
});

test('zero energy spread has no thermal reference',()=>{
  for(const s of run(config({drive:0,nc:3,modes:[{type:'fock',n:0}]})).spectra){
    assert.equal(s.microcanonical,null);
    close(s.meanInfinity,1);
  }
  const c=config({nc:3,eta:[0],spin:{theta:Math.atan2(.73,.7),phi:0},modes:[{type:'fock',n:0}],
    stages:Array.from({length:3},()=>({det:.7,duration:.1}))});
  assert.equal(run(c).spectra[0].microcanonical,null);
});

test('infinite mean retains coherences in degenerate blocks',()=>{
  const vm=require('node:vm'), fs=require('node:fs'), context={};
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(__dirname+'/engine.js','utf8'),context);
  // In a rotated degenerate subspace the observable is off diagonal.
  const rho={re:[.5,.5,0,.5,.5,0,0,0,0],im:Array(9).fill(0)};
  const z={re:[0,1,0,1,0,0,0,0,-1],im:Array(9).fill(0)};
  const s=context.labSpectrum([0,5e-11,1],rho,z,[],[],0);
  close(s.meanInfinity,1);
  assert.equal(s.dEff,null);
  assert.equal(s.meanWindow,null);
});
