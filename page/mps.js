'use strict';
// The MPS experiment has its own lifecycle, independent of the dense run.
function setupMPS({$, benchmarks, model, views, number, numeric, bundle, fmt, example, createWorker, save}) {
  let job = null, last = null, currentPartial = false;
  const status = message => { $('mps-status').textContent = message; };
  const changed = () => {
    if(last && !job)status('Settings changed. The trace and record still refer to the last run.');
  };
  const custom = () => $('protocol').value==='custom';
  const start = () => $('mps-start').value;
  const mass = () => $('mps-mass').value;
  const preset = () => model(number('mps-n'),mass(),number('mps-site'));
  const phases = () => start()==='thermal' && $('solver').value==='phase';
  const dets = () => example.map((_,i)=>custom() ? number('mps-det-'+i) : $('protocol').value==='b' ? preset().drive : 0);
  const allowVector = () => start()!=='thermal' && number('mps-nc')<=6;
  function describe() {
    const p=preset();
    $('solver-choice').hidden=start()!=='thermal';
    $('figure-note').hidden=$('protocol').value!=='b';
    $('phase-options').hidden=!phases();
    $('draws').disabled=$('seed').disabled=!phases();
    $('bond-label').hidden=$('bond').disabled=phases();
    $('mps-run').textContent=phases()?'Run random phases':'Run MPS';
    $('custom').hidden=!custom();
    example.forEach((_,i)=>{ $('mps-det-'+i).disabled=!custom(); });
    $('refine-option').hidden=start()!=='vacuum';
    $('vector-option').hidden=!allowVector();
    const det = custom() ? 'Three equal stages' : 'Δ = '+dets()[0]+' MHz';
    const means = start()==='thermal' ? ' · n̄ by mode = '+p.nbar.join(', ') : '';
    $('mps-setup').textContent='Spin +z · Ω = '+p.drive+' MHz · '+det+' · '+fmt(number('periods')/p.drive)+' µs'+means+'.';
    $('mps-calibration').textContent=mass()==='mixed' ? '' : (mass()==='legacy' ?
      'Using the v0.2 equal-mass benchmark and its original recoil calibration.' : 'Using equal masses with the same Raman geometry.');
    $('mps-caution').textContent=phases() ?
      'Each full vector grows with the number of modes. Five ions can take minutes. With few draws, both the trace and its estimated uncertainty can be noisy.' :
      start()==='thermal' && p.N<4 ?
      'Compare with the dense solver above using the same inputs. Its displacement operator uses a different finite basis.' :
      start()==='thermal' ?
      'In six tests the 13-period fluctuation was about 7–11% high even at bond 16. The difference between bonds 12 and 16 can understate the error. Try the reference comparison.' :
      start()==='vacuum' ? 'In the vacuum benchmark, the time step limits accuracy. Compare 48 and 96 steps per period.' :
      'Excited motion needs more bond capacity. Even a cap of 16 can leave visible errors.';
    changed();
  }
  function setup() {
    views.chain('mps-',number('mps-n'));
    describe();
  }
  function numericalDefaults() {
    const [nc,bond,steps] = start()==='thermal' ? [10,12,48] : start()==='vacuum' ? [6,10,96] : [8,16,96];
    $('mps-nc').value=nc; $('bond').value=bond; $('steps').value=steps;
    $('refine').checked=true; $('vector').checked=false;
    describe();
  }
  function load(vacuum) {
    $('mps-start').value=vacuum?'vacuum':'thermal';
    $('solver').value='mps'; $('mps-site').value='0';
    $('draws').value=4; $('seed').value=20261223;
    $('mps-mass').value=vacuum?'legacy':'mixed';
    $('protocol').value=vacuum?'custom':'a';
    $('periods').value=vacuum?3:13;
    example.forEach((v,i)=>{ $('mps-det-'+i).value=v; });
    numericalDefaults(); setup();
  }
  example.forEach((v,i)=>$('mps-detunings').append(numeric('mps-det-'+i,'Stage '+(i+1),v)));
  setup();
  benchmarks.onLoad(r=>{
    $('mps-n').value=String(r.N);
    load(false);
    $('protocol').value=r.det?'b':'a';
    $('mps-nc').value=r.nc;
    describe();
    status('Benchmark loaded. Run MPS or choose random phases.');
  });
  $('mps-n').onchange = () => { $('mps-site').value='0'; setup(); };
  $('mps-site').onchange = $('mps-mass').onchange = setup;
  $('solver').onchange = describe;
  $('mps-nc').oninput = $('periods').oninput = $('protocol').onchange = describe;
  $('mps-start').onchange = numericalDefaults;
  $('mps-reset').onclick = () => load(false);
  $('vacuum').onclick = () => load(true);
  $('mps-form').oninput = changed;
  $('copy').onclick = () => {
    example.forEach((_,i)=>{ $('mps-det-'+i).value=$('det-'+i).value; });
    changed();
  };
  function finish(msg) {
    if(job) job.terminate();
    job=null;
    $('mps-run').disabled=false;
    $('mps-stop').disabled=true;
    $('mps-save').disabled=!last;
    status(msg);
  }
  function comparison(c,r,last) {
    if(!last || ['N','massModel','spinSite','stages','modes'].some(k=>JSON.stringify(c[k])!==JSON.stringify(last.config[k])))return '';
    let diff=0, count=0, idx=0;
    const prev=last.result;
    r.t.forEach((t,i)=>{
      while(idx<prev.t.length && prev.t[idx]<t-1e-10)idx++;
      if(idx<prev.t.length && Math.abs(prev.t[idx]-t)<1e-10){
        diff=Math.max(diff,Math.abs(prev.sz[idx]-r.sz[i]));count++;
      }
    });
    const old=last.config;
    const oldMethod=old.draws?last.result.draws+' phase draws':'bond '+old.bond;
    return 'Largest change from the previous run (cutoff '+old.nc+', '+oldMethod+', '+old.stepsPerPeriod+
      ' steps/period) is '+fmt(diff)+' across '+count+' shared times.';
  }
  function config() {
    const {N,drive,omega,eta,nbar,masses,spinSite}=preset();
    const periods=number('periods'), stepsPerPeriod=number('steps');
    const refine=start()==='vacuum' && $('refine').checked;
    // End every stage exactly. Paired grids share every second point, including switches.
    const factor=refine ? 2 : 1;
    const count=factor*Math.ceil(periods*stepsPerPeriod/(3*factor)-1e-12);
    return {N,drive,omega,eta,massModel:mass(),masses,spinSite,
      stages:dets().map(det=>({det,duration:periods/(3*drive)})),
      spin:{theta:0,phi:0},modes:nbar.map(n=>start()==='thermal'?{type:'thermal',nbar:n}:{type:'fock',n:start()==='vacuum'?0:1}),
      nc:number('mps-nc'),stepsPerPeriod,
      ...(phases()?{draws:number('draws'),seed:number('seed')}:{bond:number('bond')}),
      stepCounts:[count,count,count],refine,vector:allowVector() && $('vector').checked};
  }
  $('mps-form').onsubmit = event => {
    event.preventDefault();
    if (job || !$('mps-form').reportValidity())return;
    const c=config(), thermal=c.modes[0].type==='thermal';
    const started=Date.now(), previous=last;
    const phase=!!c.draws;
    currentPartial=false;
    $('match-info').textContent='';
    $('mps-progress').value=0;
    $('mps-run').disabled=true; $('mps-stop').disabled=false; $('mps-save').disabled=true;
    status('Calculating the spin trace…');
    try {
      const current=job=createWorker();
      current.onerror=e=>{if(job===current) finish('Error — '+e.message);};
      current.onmessage=({data})=>{
        if(job!==current)return;
        if(data.type==='progress') $('mps-progress').value=data.fraction;
        if(data.type==='error') finish('Error — '+data.message);
        if(data.type!=='mps-result' && data.type!=='partial')return;
        const r=data.result,partial=data.type==='partial';
        $('mps-diff').textContent=partial?'':comparison(c,r,previous);
        const method=phase?'random-phase':thermal?'locally-purified-mps':'pure-state-mps';
        last={method,release:bundle.release,engineVersion:bundle.mpsVersion,config:c,result:r,
          partial,elapsedMs:Date.now()-started};
        $('solver-name').textContent=phase?'Random phases':'MPS';
        views.signal('mps-',r,c,true);
        const ref=r.refinement, vec=r.vector;
        $('mps-refinement').textContent=(ref?'Maximum time-step estimate '+fmt(ref.maxStepEstimate)+
          ' at '+ref.t.length+' shared samples. The plot uses the finer grid. The export includes the extrapolation. ':'')+
          (vec?'Largest difference from the uncompressed trace '+fmt(vec.maxDifference)+' (same cutoff and time step).':'');
        const sample=r.window;
        const interval=sample?'Periods 1–13 · mean '+fmt(sample.mean)+' · δ '+fmt(sample.sd)+
          (phase?' ± '+fmt(sample.sdSE)+' jackknife SE':'')+' ('+sample.count+' times). ':'';
        $('mps-window').textContent=interval+(sample && phase ?
          'Sampling noise can inflate δ. Corrected variance '+fmt(sample.correctedVariance)+
          (sample.varianceSE==null?' (SE unavailable).':' ± '+fmt(sample.varianceSE)+' SE.') :
          sample && thermal && c.N>=4 ? 'Compression can inflate δ. Compare with an uncompressed trace.' : '');
        const label=thermal?'thermal':c.modes[0].n===0?'vacuum':'one phonon per mode';
        const info=c.N+' ion'+(c.N===1?'':'s')+' · '+label+' · '+c.massModel+' masses · spin site '+(c.spinSite+1)+
          ' from right · '+r.steps+' steps · cutoff '+c.nc+'. Initial weight kept '+(100*r.retained).toFixed(3)+'%. ';
        $('mps-diagnostics').textContent=info+(phase ?
          r.draws+' draws. Shading shows one pointwise sampling SE. Cutoff and time-step errors are separate.' :
          'Largest bond used '+r.maxBond+' (cap '+c.bond+'). Discarded weight per split reached '+
          fmt(r.maxDiscarded)+', with a sum of '+fmt(r.sumDiscarded)+'. These diagnostics do not bound the spin error.');
        currentPartial=partial;
        if(partial){
          status('Averaged '+r.draws+' of '+c.draws+' draws. Stop to retain this estimate.');
          return;
        }
        benchmarks.attach(last);
        finish(phase?'Random-phase run complete.':'MPS run complete.');
        if(JSON.stringify(config())!==JSON.stringify(c))changed();
      };
      current.postMessage({type:phase?'phase':'mps',config:c});
    } catch (e) {finish('Error — '+e.message);}
  };
  $('mps-stop').onclick=()=>{
    if(currentPartial)benchmarks.attach(last);
    finish('Stopped.'+(currentPartial?' Partial result retained ('+last.result.draws+' draws).':last?' Previous trace retained.':''));
  };
  $('mps-save').onclick=()=>{if(last)save(last.method==='random-phase'?'spin-phonon-phases.json':'spin-phonon-mps.json',last);};
  new ResizeObserver(()=>{
    $('mps-axial').onchange();
    if(last) views.signal('mps-',last.result,last.config,false);
  }).observe($('mps-trace'));
}
