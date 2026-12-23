'use strict';
// The MPS experiment has its own lifecycle, independent of the dense run.
function setupMPS({$, views, number, numeric, bundle, fmt, example, createWorker, save}) {

  let job = null, last = null;
  const status = message => { $('mps-status').textContent = message; };
  const dets = () => example.map((_,i)=>number('mps-det-'+i));
  const setup = () => {
    const N=number('mps-n'), p=bundle.axial[N-1];
    views.chain('mps-',N);
    $('mps-setup').textContent='Drive '+p.drive+' MHz · '+fmt(number('periods')/p.drive)+' µs total.';
  };
  example.forEach((v,i)=>$('mps-detunings').append(numeric('mps-det-'+i,'Stage '+(i+1),v)));
  setup();
  $('mps-n').onchange = setup;
  $('periods').oninput = setup;
  const changed = () => {
    if(last && !job)status('Settings changed. The trace and record still refer to the last run.');
  };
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
  function comparison(c,r) {
    if(!last || c.N!==last.config.N || JSON.stringify(c.stages)!==JSON.stringify(last.config.stages))return '';
    let diff=0, count=0, idx=0;
    const prev=last.result;
    r.t.forEach((t,i)=>{
      while(idx<prev.t.length && prev.t[idx]<t-1e-10)idx++;
      if(idx<prev.t.length && Math.abs(prev.t[idx]-t)<1e-10){
        diff=Math.max(diff,Math.abs(prev.sz[idx]-r.sz[i]));count++;
      }
    });
    const old=last.config;
    return 'Largest change from the previous run (cutoff '+old.nc+', bond '+old.bond+', '+old.stepsPerPeriod+
      ' steps/period) is '+fmt(diff)+' across '+count+' shared times.';
  }
  $('mps-form').onsubmit = event => {
    event.preventDefault();
    if (job || !$('mps-form').reportValidity())return;
    const N=number('mps-n'), {drive,omega,eta}=bundle.axial[N-1];
    const c={N,drive,omega,eta,stages:dets().map(det=>({det,duration:number('periods')/(3*drive)})),
      spin:{theta:0,phi:0},modes:omega.map(()=>({type:'fock',n:0})),
      nc:number('mps-nc'),bond:number('bond'),stepsPerPeriod:number('steps')};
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
        if(data.type!=='mps-result')return;
        const r=data.result;
        $('mps-diff').textContent=comparison(c,r);
        last={method:'pure-state-mps',engineVersion:bundle.mpsVersion,config:c,result:r};
        views.signal('mps-',r,c,true);
        $('mps-diagnostics').textContent=N+' ion'+(N===1?'':'s')+' · '+r.steps+' steps · Cutoff '+c.nc+
          ' · Peak bond '+r.maxBond+' of '+c.bond+'. Discarded weight per split reached '+fmt(r.maxDiscarded)+
          ', with a sum of '+fmt(r.sumDiscarded)+'.';
        finish('MPS run complete.');
        if(number('mps-n')!==N || number('mps-nc')!==c.nc || number('bond')!==c.bond ||
          number('steps')!==c.stepsPerPeriod || dets().some((d,i)=>d!==c.stages[i].det) ||
          number('periods')/(3*drive)!==c.stages[0].duration)changed();
      };
      current.postMessage({type:'mps',config:c});
    } catch (e) {finish('Error — '+e.message);}
  };
  $('mps-stop').onclick=()=>finish('Stopped.'+(last?' Previous trace retained.':''));
  $('mps-save').onclick=()=>{if(last)save('spin-phonon-mps.json',last);};
  new ResizeObserver(()=>{
    $('mps-axial').onchange();
    if(last) views.signal('mps-',last.result,last.config,false);
  }).observe($('mps-trace'));
}
