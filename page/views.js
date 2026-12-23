'use strict';
// SVG views are computed from the current configuration or a completed result.
// All data remain in the document, including the accessible line tables.
function setupViews({$, model, bundle, svgNode, number, fmt, stageColors}) {

  function html(tag, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function table(parent, caption, headings, rows) {
    const el = html('table'), tr = html('tr');
    el.append(html('caption', caption));
    for (const name of headings) {
      const [label,sub] = name.split('_');
      const cell = html('th', label);
      if (sub) cell.append(html('sub',sub));
      cell.scope = 'col'; tr.append(cell);
    }
    const head = html('thead'); head.append(tr); el.append(head);
    const body = html('tbody');
    for (const row of rows) {
      const line = html('tr');
      for (const value of row) line.append(html('td', value));
      body.append(line);
    }
    el.append(body); parent.append(el);
  }
  for (const [choice, caption] of [['mixed','Isotope masses'],['equal','Equal masses, same optics'],['legacy','Equal masses, v0.2 calibration']]) {
    table($('mode-table'),caption+' · frequencies in MHz',
      ['Ions','Ω','Mode','νⱼ','ηⱼ'],
      bundle.axial.flatMap(({N}) => {
        const p = model(N,choice);
        return p.omega.map((w,j) => [N,p.drive,j+1,w.toFixed(5),p.eta[j].toFixed(5)]);
      }));
  }
  const text = (x,y,label,attrs={}) => svgNode('text',{x,y,'text-anchor':'middle',...attrs},label);
  const line = (x1,y1,x2,y2,stroke,attrs={}) => svgNode('line',{x1,y1,x2,y2,stroke,...attrs});
  const signed = d => (d > 0 ? '+' : d < 0 ? '−' : '') + String(+Math.abs(d).toPrecision(8));

  function chain(prefix, N) {
    const sites=$(prefix+'site'), count=Math.ceil(N/2);
    if (sites.ionCount!==N) {
      sites.ionCount=N;
      sites.replaceChildren();
      for(let j=0;j<count;j++) {
        const name = j===0 ? (N===1?'Only ion':'End · Fig. 2 assumption') :
          2*j===N-1?'Center · alternative':'One site inward · alternative';
        const option=html('option',name);
        option.value=String(j); sites.append(option);
      }
      sites.value='0';
    }
    sites.disabled=count===1;
    const site=Number(sites.value);
    const p = model(N,$(prefix+'mass').value,site), select = $(prefix+'axial');
    $(prefix+'site-note').textContent=(count>1 ? 'Mirror positions are equivalent. ' : '')+
      'Couplings η by mode · '+p.eta.map(v=>v.toFixed(3)).join(', ')+'.';
    const previous = select.children.length === N ? select.value : '0';
    select.replaceChildren();
    p.omega.forEach((v,j) => {
      const option = html('option', (j+1)+' · '+v.toFixed(3)+' MHz');
      option.value = String(j); select.append(option);
    });
    select.value = previous;
    select.onchange = () => {
      const j = Number(select.value), b = p.vectors[j], peak = Math.max(...b.map(Math.abs));
      const target = $(prefix+'chain'), w = Math.max(280, target.getBoundingClientRect().width);
      const h = 205, cx = w/2, cy = 98;
      const describe = N === 1 ? 'One ion moves along the trap axis.' : j === 0 ?
        'All ions move in phase.' : j === 1 ? 'The ends move in opposite directions.' : 'Arrows show relative motion along the trap.';
      const location = N === 1 ? 'One addressed magnesium-25 ion.' :
        'Magnesium-25 at position '+(site+1)+' from the right carries the spin. All other ions are magnesium-26.';
      const svg = svgNode('svg',{viewBox:'0 0 '+w+' '+h,role:'img','aria-label':
        location+' Perpendicular BR and RR Raman beams give a kick to the right, along the trap. Mode '+
        (j+1)+'. '+describe+' Relative amplitudes from left to right, '+b.slice().reverse().map(x=>x.toFixed(3)).join(', ')+'.'});
      // Reflect the site order to place site zero on the right, as drawn in Fig. 2.
      // Choose the otherwise arbitrary phase of each mode so that the spin site moves right when it is mobile.
      const span = Math.min(230*p.positions[N-1],w-154);
      const center = N===1 ? cx : Math.min(cx,w-112-(p.positions[site] ? -p.positions[site]*span/(2*p.positions[N-1]) : 0));
      const scale = span/(2*p.positions[N-1] || 1);
      const points = p.positions.map(x => center - x*scale);
      const gap = N===1 ? 76 : Math.min(...points.slice(1).map((v,i)=>points[i]-v));
      const r = Math.min(16,.25*gap,w/24);
      const start = points[site];
      // The central rays have equal transverse components and opposite axial components.
      for (const sign of [-1,1]) {
        const color = sign<0 ? '#99dbff' : '#ffc48d';
        const ray = u => [start+sign*u,cy-u];
        // The beam envelopes cover the chain. The arrows mark representative
        // wave vectors through the spin, not individual focusing spots.
        const x0=points[N-1]-36, x1=points[0]+36;
        svg.append(svgNode('path',{d:'M'+(x0+sign*64)+' '+(cy-64)+' H'+(x1+sign*64)+
          ' l'+(-sign*93)+' 93 H'+(x0-sign*29)+' Z',fill:color,opacity:.055}));
        for (const [size,alpha] of [[49,.035],[24,.058],[9,.14],[2,.88]]) {
          svg.append(line(...ray(73),...ray(-29),color,{'stroke-width':size,opacity:alpha}));
        }
        const [ax,ay]=ray(41);
        svg.append(svgNode('path',{d:'M'+ax+' '+ay+' l'+(sign*4)+' -12 l'+(sign*8)+' 8 Z',fill:color}),
          text(start+sign*68,16,sign<0?'BR · 280 nm':'RR · 280 nm',{fill:color,'font-size':14,'font-weight':600}));
      }
      svg.append(svgNode('path',{d:'M'+(start-22)+' '+(cy-22)+' l22 -22 l22 22',fill:'none',stroke:'#c7e9ed','stroke-width':1}),
        text(start,42,'90°',{fill:'#e5f6ff','font-size':13}));
      svg.append(line(4,cy,w-4,cy,'#98c2cd',{'stroke-dasharray':'3 4'}));
      const axisEnd = cx+106;
      svg.append(text(cx-113,197,'Δk = k',{fill:'#def4f0','text-anchor':'start','font-size':14}),
        text(cx-65,199,'BR',{fill:'#99dbff','font-size':11}),
        text(cx-38,197,'− k',{fill:'#def4f0','font-size':14}),
        text(cx-18,199,'RR',{fill:'#ffc48d','font-size':11}),
        line(cx+2,192,axisEnd,192,'#b1e6d9',{'stroke-width':1.6}),
        svgNode('path',{d:'M'+axisEnd+' 192 l-9 -4 v8 Z',fill:'#b1e6d9'}),
        text(cx+53,185,'trap axis',{fill:'#def4f0','font-size':12}));
      for (const [i,x] of points.entries()) {
        const color = i!==site ? '#79cfe3' : '#ffba6b';
        const circle = (radius,fill,opacity=1,other={}) =>
          svg.append(svgNode('circle',{cx:x,cy,r:radius,fill,opacity,...other}));
        for(let k=9;k>0;k--) circle(r*(1+.22*k),color,.021*(10-k));
        if (i===site) circle(r*1.6,'none',.7,{stroke:color,'stroke-width':1});
        circle(r,i!==site?'#2899bb':'#e48836');
        for(let k=10;k>0;k--) circle(r*k/11,color,.35,{cx:x-r*(10-k)/40,cy:cy-r*(10-k)/40});
        circle(.64*r,'#fff',.50,{cx:x-r*.15,cy:cy-r*.15});
        circle(.27*r,'#fff',.98,{cx:x-r*.27,cy:cy-r*.27});
        const dx = (b[i]/peak)*Math.min(38,gap*.68);
        const y=138;
        if (Math.abs(dx)<1.5) {
          svg.append(svgNode('circle',{cx:x,cy:y,r:1.6,fill:color}));
        } else {
          const s = Math.sign(dx), end = x+dx/2, head = Math.min(5,Math.abs(dx)*.65);
          svg.append(line(x-dx/2,y,end,y,color,{'stroke-width':2}),
            svgNode('path',{d:'M'+(end-head*s)+' '+(y-head*.8)+' L'+end+' '+y+' L'+(end-head*s)+' '+(y+head*.8),fill:'none',stroke:color,'stroke-width':2}));
        }
      }
      svg.append(text(start,164,'²⁵Mg⁺ · spin',{fill:'#ffcf90','font-size':14}));
      // Name each group of spectators on its own side of the addressed ion.
      // Leader lines keep their labels apart even on the narrowest screens.
      function spectators(first,last,side) {
        const middle=(points[first]+points[last])/2;
        const pos=start+side*Math.max(75,Math.abs(middle-start));
        svg.append(line(middle,145,pos,151,'#79cfe3',{'stroke-width':1}),
          text(pos,164,'²⁶Mg⁺',{fill:'#ceefff','font-size':14}));
      }
      if(site<N-1) spectators(site+1,N-1,-1);
      if(site>0) spectators(0,site-1,1);
      target.replaceChildren(svg);
      $(prefix+'motion').textContent = describe+'  η'+String(j+1).replace(/[1-5]/g,v=>'₁₂₃₄₅'[v-1])+' = '+p.eta[j].toFixed(3)+
        (N>1?' · Chain length '+((p.positions[N-1]-p.positions[0])*p.lengthUm).toFixed(1)+' µm':'');
    };
    select.onchange();
  }
  const compact = v => String(Number(v.toPrecision(4))).replace('-','−');
  function signal(prefix, r, c, reset) {
    const target = $(prefix+'trace'), width = target.getBoundingClientRect().width;
    if (!width) return;
    const final = r.t.at(-1), left = 35, right = width-15;
    const x = t => left+(right-left)*t/final, y = z => 96-63*z;
    const svg = svgNode('svg',{viewBox:'0 0 '+width+' 207',role:'img','aria-label':
      c.N+' ions. Spin z from '+fmt(Math.min(...r.sz))+' to '+fmt(Math.max(...r.sz))+' over '+fmt(final)+' microseconds. Use the slider for exact samples.'});
    let start = 0;
    const fixed = c.stages.every(s=>s.det===c.stages[0].det);
    const segments = fixed ? [{det:c.stages[0].det,duration:final}] : c.stages;
    segments.forEach(({det,duration},i) => {
      const x0=x(start), x1=x(start+duration), span=x1-x0;
      svg.append(svgNode('rect',{x:x0,y:24,width:span,height:144,fill:stageColors[i],opacity:.045}));
      if (i>0) svg.append(line(x0,24,x0,168,'#6c7d80',{'stroke-dasharray':'4 4'}));
      const label = signed(det)+' MHz';
      if(span>14) {
        const heading = text((x0+x1)/2,15,span > label.length*7.7 ? label : String(i+1));
        heading.style.fill=stageColors[i]; svg.append(heading);
      }
      start+=duration;
    });
    for (const z of [-1,0,1]) svg.append(line(left,y(z),right,y(z),z?'#cddbdc':'#9db0b1'),
      text(left-7,y(z)+4,z===1?'+1':String(z),{'text-anchor':'end'}));
    const nTicks = width<340 ? 2:4;
    const timeScale = prefix==='mps-' ? c.drive : 1;
    for(let i=0;i<=nTicks;i++) svg.append(text(x(final*i/nTicks),183,compact(final*timeScale*i/nTicks),{'text-anchor':i===nTicks?'end':i===0?'start':'middle'}));
    if (r.se) {
      const edge=sign=>r.t.map((t,i)=>x(t).toFixed(2)+','+y(Math.max(-1,Math.min(1,r.sz[i]+sign*r.se[i]))).toFixed(2));
      svg.append(svgNode('polygon',{points:edge(1).concat(edge(-1).reverse()).join(' '),fill:'#8bcfc8',opacity:.68}));
    }
    svg.append(text((right+left)/2,203,prefix==='mps-'?'Drive periods (t / τₛ)':'Time (µs)'),
      svgNode('path',{d:r.t.map((t,i)=>(i?'L':'M')+x(t).toFixed(2)+' '+y(r.sz[i]).toFixed(2)).join(' '),
        stroke:'#075e61',fill:'none','stroke-width':2,'stroke-linejoin':'round'}));
    const stem=line(0,24,0,168,'#984516'),marker=svgNode('circle',{r:4.5,fill:'#984516',stroke:'white','stroke-width':1.5});
    svg.append(stem,marker); target.replaceChildren(svg);
    const probe = $(prefix+'sample');
    $(prefix+'probe').hidden = false; probe.max = r.t.length-1;
    if (reset) probe.value = 0;
    probe.oninput = () => {
      const i=+probe.value, pos=x(r.t[i]);
      marker.setAttribute('cx',pos); marker.setAttribute('cy',y(r.sz[i]));
      stem.setAttribute('x1',pos); stem.setAttribute('x2',pos);
      const value = (fixed ? fmt(r.t[i]*c.drive)+' periods' : 'Stage '+(r.stage[i]+1))+' · '+fmt(r.t[i])+' µs · ⟨σz⟩ '+fmt(r.sz[i])+(r.se?' ± '+fmt(r.se[i])+' SE':'');
      $(prefix+'readout').textContent=value; probe.setAttribute('aria-valuetext',value);
    };
    svg.onclick = ev => {
      const t=(ev.clientX-svg.getBoundingClientRect().left-left)/(right-left)*final;
      probe.value = r.t.reduce((best,v,i)=>Math.abs(t-v)<Math.abs(t-r.t[best]) ? i : best,0);
      probe.oninput();
    };
    probe.oninput();
  }
  function density(r, c, energy) {
    const host = $(energy?'energies':'gaps'), width = host.getBoundingClientRect().width;
    if (!width) return;
    const bins = number('bins'), full = $('extent').value==='all';
    const rows = r.spectra.map((s,i) => {
      const a=energy?s.energy:s.frequency, w=energy?s.weight:s.power;
      const total=w.reduce((x,y)=>x+y,0);
      let top=0, stop=0, mass=0;
      for(let j=0;j<w.length;j++){
        if(w[j]>w[top]) top=j;
        if(mass<.999*total || full) stop=j;
        mass+=w[j];
      }
      return {a,w,top,det:c.stages[i].det,limit:a[stop]||0};
    }).filter((row,i)=>c.stages.findIndex(s=>s.det===row.det)===i);
    const low=energy?Math.min(0,...rows.map(v=>v.a[0])):0;
    const high=Math.max(...rows.map(v=>v.limit),low+.01);
    const dx=(high-low)/bins;
    let peak=0;
    for(const row of rows){
      const h=row.values=new Float64Array(bins);
      row.a.forEach((v,i)=>{
        if(v<=high) h[Math.min(bins-1,Math.floor((v-low)/dx))]+=row.w[i]/dx;
      });
      peak=Math.max(peak,...h);
    }
    host.replaceChildren();
    const scale=peak||1, left=53, right=width-5, step=(right-left)/bins;
    for(const [i,row] of rows.entries()){
      const wrap=html('div'), head=html('div');
      wrap.className='density'; wrap.style.setProperty('--stage',stageColors[i]); head.className='row';
      const label='Δ = '+signed(row.det)+' MHz';
      const top=row.w[row.top]>0 ? 'Top line '+compact(row.a[row.top])+' MHz' : 'No oscillating lines';
      head.append(html('strong',label),html('span',top));
      const svg=svgNode('svg',{viewBox:'0 0 '+width+' 114',role:'img','aria-label':label+'. '+top+
        '. '+(energy?'Probability':'Spin power')+' per MHz, bin width '+fmt(dx)+' MHz.'});
      for (const f of [0,.5,1]) {
        const yy=84-74*f;
        svg.append(line(left,yy,right,yy,'#cfdbdc'),text(left-6,yy+4,compact(scale*f),{'text-anchor':'end'}));
      }
      row.values.forEach((v,k)=>{
        if(!v)return;
        const h=74*v/scale;
        const bar=svgNode('rect',{x:left+k*step,y:84-h,width:step*.93,height:h,fill:stageColors[i]});
        bar.append(svgNode('title',{},fmt(low+dx*k)+' to '+fmt(low+dx*(k+1))+' MHz · '+fmt(v)+' per MHz'));
        svg.append(bar);
      });
      const count = width<340? 2:4;
      for(let k=0;k<=count;k++)svg.append(text(left+(right-left)*k/count,104,compact(low+(high-low)*k/count),
        {'text-anchor':k===0?'start':k===count?'end':'middle'}));
      const marker=svgNode('rect',{y:8,width:step,height:78,fill:'none',stroke:'#984516','stroke-width':2,'pointer-events':'none'});
      svg.append(marker);
      const probe=html('input'), readout=html('output'), probeLabel=html('label');
      probe.id=(energy?'energy':'gap')+'-bin-'+i;
      Object.assign(probe,{type:'range',min:0,max:bins-1,step:1,value:0});
      probeLabel.htmlFor=probe.id;
      probeLabel.textContent=(energy?'Energy':'Frequency')+' bin · '+label;
      readout.setAttribute('for',probe.id);
      probe.oninput=()=>{
        const k=+probe.value;
        marker.setAttribute('x',left+k*step);
        const value=fmt(low+dx*k)+' to '+fmt(low+dx*(k+1))+' MHz · '+fmt(row.values[k])+' per MHz';
        readout.textContent=value; probe.setAttribute('aria-valuetext',value);
      };
      probe.oninput();
      wrap.append(head,svg,probeLabel,probe,readout);host.append(wrap);
    }
    host.append(html('p',(energy?'Energy / h (MHz) · Probability':'Frequency (MHz) · Power')+' per MHz · Bin width '+fmt(dx)+' MHz'));
  }
  function spectra(r,c,reset) {
    $('spectral-results').hidden=false;
    const unique=r.spectra.map((s,i)=>({s,det:c.stages[i].det})).filter((row,i)=>c.stages.findIndex(s=>s.det===row.det)===i);
    const dets = unique.map(row=>row.det);
    $('spectral-status').textContent = c.N+' '+(c.N===1?'ion':'ions')+' · '+dets.map(signed).join(' / ')+' MHz · '+
      (new Set(dets).size===3?'Scales match across detunings for each quantity.':'Equal detunings give identical spectra.');
    density(r,c,true); density(r,c,false);
    if(!reset)return;
    $('metrics').replaceChildren();
    const metric = x => Number.isFinite(x) ? compact(x) : '—';
    table($('metrics'),'Fixed detuning · spin averages, fluctuations and level counts',
      ['Δ (MHz)','Time average (forever)','Thermal value','Fluctuation (forever)','Time average (1–13 periods)','Fluctuation (1–13 periods)','D_eff','D_mix'],
      unique.map(({s,det})=>[signed(det),...['meanInfinity','microcanonical','deltaInfinity','meanWindow','deltaWindow','dEff','dMix'].map(k=>metric(s[k]))]));
    $('peak-table').replaceChildren();
    for(const [i,{s}] of unique.entries()){
      const strongest=w=>w.reduce((a,v,k)=>{
        if(v>0&&(a.length<5||v>w[a[4]])){a.push(k);a.sort((x,y)=>w[y]-w[x]);a.length=Math.min(5,a.length);}
        return a;
      },[]);
      const ei=strongest(s.weight), fi=strongest(s.power);
      const val=(a,j)=>j===undefined?'—':a[j].toPrecision(5);
      const rows=Array.from({length:Math.max(ei.length,fi.length)},(_,k)=>[val(s.energy,ei[k]),val(s.weight,ei[k]),val(s.frequency,fi[k]),val(s.power,fi[k])]);
      table($('peak-table'),'Δ = '+signed(dets[i])+' MHz · Ranked independently by weight',
        ['E/h (MHz)','Probability','f (MHz)','Power'],rows);
    }
  }
  return {chain, signal, spectra};
}
