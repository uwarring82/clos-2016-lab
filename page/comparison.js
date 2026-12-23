'use strict';
// Separate cross-method records from a solver's complete native record.
function validateBenchmark(record, benchmarks) {
  function requireCondition(test, message) { if (!test) throw new Error(message); }
  const object = o=>o!==null && typeof o==='object' && !Array.isArray(o);
  const fields=(o,keys)=>object(o) && Object.keys(o).length===keys.length && keys.every(k=>Object.hasOwn(o,k));
  const name=(s,n)=>typeof s==='string' && s.trim().length>0 && [...s].length<=n;
  const array=(xs,ok)=>Array.isArray(xs) && xs.length===625 && xs.every((x,i)=>Number.isFinite(x) && ok(x,i));
  requireCondition(fields(record,['format','referenceHash','method','settings','periods','sz','uncertainty',
    'elapsedMs','peakBytes','hardware']) && record.format==='clos-benchmark-v1','Use the clos-benchmark-v1 format.');
  const index=benchmarks.findIndex(b=>b.referenceHash===record.referenceHash);
  requireCondition(index>=0,'Unknown reference hash. Choose one of the six benchmark records.');
  const {method,settings,periods,sz,uncertainty:u,elapsedMs,peakBytes,hardware}=record;
  requireCondition(name(method,80) && object(settings),'Supply a method name and settings.');
  requireCondition((elapsedMs===null || (Number.isFinite(elapsedMs) && elapsedMs>=0)) &&
    (peakBytes===null || (Number.isSafeInteger(peakBytes) && peakBytes>=0)) &&
    (hardware===null || name(hardware,200)),'Invalid timing, memory or hardware field.');
  requireCondition(array(periods,(v,i)=>v>=0 && v<=13 && Math.abs(v-i/48)<1e-9),'Use all 625 times from 0 to 13 periods.');
  requireCondition(array(sz,x=>Math.abs(x)<=1.00000001) && sz[0]>=.99999999,
    'Use a normalized spin trace starting at +1.');
  requireCondition(u===null || (fields(u,['kind','values']) && ['estimate','pointwise-se','absolute-bound'].includes(u.kind)
    && array(u.values,x=>x>=0 && x<=2)),'Provide an uncertainty kind and 625 nonnegative widths, or null.');
  return index;
}

function setupComparison({$,bundle,save,svgNode}) {
  const cases=bundle.benchmarks, choose=$('case'), slider=$('bench-time'), host=$('overlay');
  const current=()=>cases[Number(choose.value)];
  const f=(n,d=4)=>n.toFixed(d).replace('-','−');
  const name=r=>r.N+' ions · Δ = '+(r.det?'Ω':'0')+' · cutoff '+r.nc;
  const html=(tag,s)=>{const a=document.createElement(tag);a.textContent=s;return a;};
  const peak=(a,b)=>Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
  const sd=z=>{
    const v=z.filter((_,i)=>i>=48 && i%6===0), mean=v.reduce((x,y)=>x+y)/97;
    return Math.sqrt(v.reduce((sum,z)=>sum+(z-mean)**2,0)/96);
  };
  const error=r=>r.sdSE==null?'':' ± '+f(r.sdSE,5);
  const grid=Array.from({length:625},(_,i)=>i/48);
  const rows=html('table',''),head=html('tr','');
  for(const label of ['Ions','Δ','Cutoff','δ reference','δ₁₂','δ₁₆','Peak |12 − 16|','Peak |16 − ref|']){
    const th=html('th',label);th.scope='col';head.append(th);
  }
  rows.append(head);
  cases.forEach(({reference:r,bond12:a,bond16:b},index)=>{
    const option=html('option',name(r));option.value=String(index);choose.append(option);
    const line=html('tr','');
    for(const val of [r.N,r.det?'Ω':'0',r.nc,f(sd(r.sz),5)+error(r),f(sd(a)),f(sd(b)),f(peak(a,b)),f(peak(b,r.sz))]){
      line.append(html('td',String(val)));
    }
    rows.append(line);
  });
  $('case-table').append(rows);
  choose.value='0';
  let extra=null, origin='', loadPreset;
  const record=(item,method,settings,sz,uncertainty,elapsedMs=null)=>({
    format:'clos-benchmark-v1',referenceHash:item.referenceHash,method,settings,periods:grid,
    sz,uncertainty,elapsedMs,peakBytes:null,hardware:null});
  const band=values=>values?{kind:'pointwise-se',values}:null;
  function settings(r) {
    const {N,nc,det,drive,omega,eta,masses,nbar,periods,stepsPerPeriod,spinSite}=r;
    return {N,nc,det,drive,omega,eta,masses,nbar,periods,stepsPerPeriod,spinSite,spin:'+z',split:'Strang',displacement:'finite-unitary'};
  }
  function show() {
    const item=current(), r=item.reference, ref=sd(r.sz);
    $('case-summary').textContent=(r.draws?r.draws+' random-phase vectors':'All 2,401 thermal inputs')+
      ' · '+r.stepsPerPeriod+' steps per period · mixed masses · Ω = '+r.drive+' MHz';
    $('bench-finding').textContent='Over periods 1–13, bond 16 gives δ = '+f(sd(item.bond16),5)+
      ', '+f(100*(sd(item.bond16)/ref-1),1)+'% above the reference of '+f(ref,5)+error(r)+'.'+
      (extra?' Additional trace δ = '+f(sd(extra.sz),5)+'.':'');
    $('extra-key').hidden=!extra;
    $('extra-key').textContent=extra ? origin+' · '+extra.method : '';
    $('clear-run').disabled=$('export-extra').disabled=!extra;
    $('export-which').value=extra?'extra':'reference';
    $('band-note').textContent=(r.draws?'Teal shading shows one sampling standard error on either side of the reference at each time. ':'The reference has no sampling error. ')+
      (extra?.uncertainty?'Blue shading shows the reported '+extra.uncertainty.kind+' of the added run. ':'')+
      (extra?.uncertainty?'The lower plot includes only the reference uncertainty. ':'')+
      'The MPS curves have no calibrated error band.';
    draw();
  }
  function draw(){
    const width=host.getBoundingClientRect().width;
    if(!width)return;
    const H=width<530?365:425,L=45,R=width-13;
    const item=current(),r=item.reference;
    const x=i=>L+(R-L)*i/624;
    const svg=svgNode('svg',{viewBox:'0 0 '+width+' '+H,role:'img','aria-label':name(r)+
      '. Spin z and deviations from the uncompressed reference over 13 periods. Use the slider to inspect samples.'});
    const label=(x,y,s,anchor='start')=>svg.append(svgNode('text',{x,y,'text-anchor':anchor},s));
    const series=[[item.bond12,'#a74412','7,3'],[item.bond16,'#5d4cb1','2,2'],[r.sz,'#075e61','none']];
    if(extra)series.push([extra.sz,'#1359a4','9,2,2,2']);
    for(const diff of [false,true]){
      const top=diff?H*.59:30,bot=diff?H-39:H*.47;
      const scale=diff?Math.max(.12,extra?peak(extra.sz,r.sz)*1.03:0):1;
      const y=v=>top+(bot-top)*(1-v/scale)/2;
      label(L,top-12,diff?'Difference from reference':'Spin expectation ⟨σz⟩');
      for(const a of [-1,-.5,0,.5,1]){
        const v=a*scale;
        svg.append(svgNode('path',{d:'M'+L+' '+y(v)+'H'+R,stroke:a?'#e1e9e9':'#8fa6ab'}));
        label(L-5,y(v)+4,a===0?'0':f(v,diff?2:1),'end');
      }
      for(const t of width<560?[0,3,6,9,13]:[0,2,4,6,8,10,12,13]){
        svg.append(svgNode('path',{d:'M'+x(t*48)+' '+top+'V'+bot,stroke:'#e1e9e9'}));
        if(diff)label(x(t*48),bot+16,t,'middle');
      }
      const pts=vs=>vs.map((v,i)=>x(i).toFixed(2)+','+y(Math.max(-scale,Math.min(scale,v))).toFixed(3));
      const shade=(values,sigma,fill)=>{
        const edge=s=>pts(values.map((v,i)=>v+s*sigma[i]));
        svg.append(svgNode('polygon',{points:edge(1).concat(edge(-1).reverse()).join(' '),fill,opacity:.58}));
      };
      if(r.se)shade(diff?r.sz.map(()=>0):r.sz,r.se,'#64c2b5');
      if(!diff && extra?.uncertainty)shade(extra.sz,extra.uncertainty.values,'#97c2f0');
      for(const [values,stroke,dash] of series){
        const vs=diff?values.map((z,i)=>z-r.sz[i]):values;
        svg.append(svgNode('polyline',{points:pts(vs).join(' '),stroke,fill:'none','stroke-dasharray':dash,
          'stroke-width':diff && values===r.sz?1:1.75,'stroke-linejoin':'round'}));
      }
    }
    label((L+R)/2,H-2,'Drive periods','middle');
    const cursor=svgNode('line',{y1:25,y2:H-39,stroke:'#192e39','stroke-dasharray':'3 3'});
    svg.append(cursor);host.replaceChildren(svg);
    slider.oninput=()=>{
      const i=+slider.value;
      cursor.setAttribute('x1',x(i));cursor.setAttribute('x2',x(i));
      const read=f(i/48,3)+' periods · Ref '+f(r.sz[i])+(r.se?' ± '+f(r.se[i]):'')+
        ' · Bond 12 '+f(item.bond12[i])+' · Bond 16 '+f(item.bond16[i])+
        (extra?' · Added '+f(extra.sz[i])+(extra.uncertainty?' ± '+f(extra.uncertainty.values[i]):''):'');
      $('bench-value').textContent=read;slider.setAttribute('aria-valuetext',read);
    };
    svg.onclick=e=>{slider.value=Math.round((e.clientX-svg.getBoundingClientRect().left-L)/(R-L)*624);slider.oninput();};
    slider.oninput();
  }
  const clear=()=>{extra=null;$('import-status').textContent='';show();};
  choose.onchange=clear;$('clear-run').onclick=clear;
  $('apply-case').onclick=()=>loadPreset(current().reference);
  $('export-run').onclick=()=>{
    const item=current(),r=item.reference,key=$('export-which').value;
    const out=key==='extra'?extra:key==='reference'?
      record(item,r.method,{...settings(r),draws:r.draws,seed:r.seed,rng:r.draws?'PCG64':null},r.sz,band(r.se)):
      record(item,'locally-purified-mps',{...settings(r),bond:Number(key.slice(4))},item[key],null);
    validateBenchmark(out,cases);
    save('clos-'+r.N+'-'+key+'.json',out);
  };
  $('import-run').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    try{
      if(file.size>1000000)throw new Error('Use a JSON file of at most 1 MB.');
      const run=JSON.parse(await file.text());
      const i=validateBenchmark(run,cases);
      extra=run;origin='Imported';choose.value=String(i);
      $('import-status').textContent='Matched to '+name(current().reference)+'. Method and uncertainties are self-reported.';
      show();
    }catch(error){$('import-status').textContent='Could not load this file. '+error.message;}
    e.target.value='';
  };
  show();
  new ResizeObserver(draw).observe(host);
  return {
    onLoad:fn=>{loadPreset=fn;},
    attach(run){
      const c=run.config,result=run.result;
      const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
      const index=cases.findIndex(({reference:r})=>c.massModel==='mixed' && c.spinSite===0 &&
        c.N===r.N && c.nc===r.nc && c.stepsPerPeriod===r.stepsPerPeriod && c.drive===r.drive &&
        same(c.omega,r.omega) && same(c.eta,r.eta) && c.stages.every(s=>s.det===r.det) &&
        c.modes.every((m,j)=>m.type==='thermal' && m.nbar===r.nbar[j]) &&
        result.t.length===625 && result.t.every((t,i)=>Math.abs(t*c.drive-grid[i])<1e-9));
      const note=$('match-info');
      if(index<0){
        note.textContent='No matching reference for this run.';
        if(origin==='Browser run')clear();
        return;
      }
      const item=cases[index],r=item.reference;
      const params={...settings(r),engineVersion:run.engineVersion,partial:run.partial};
      if(result.se)Object.assign(params,{draws:result.draws,seed:c.seed,rng:'xoshiro128**'});
      else params.bond=c.bond;
      extra=record(item,run.method,params,result.sz,band(result.se),run.elapsedMs);
      origin='Browser run';choose.value=String(index);
      run.referenceHash=item.referenceHash;
      note.textContent='Peak difference from '+(r.draws?'sampled':'enumerated')+' reference '+f(peak(result.sz,r.sz))+
        '. Reference δ = '+f(sd(r.sz),5)+error(r)+'.';
      $('import-status').textContent='Current browser run matched to '+name(r)+'.';
      show();
    }
  };
}
if (typeof module!=='undefined') module.exports={validateBenchmark};
