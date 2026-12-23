'use strict';
// SVG views are computed from the current configuration or a completed result.
// All data remain in the document, including the accessible line tables.
function setupViews({$, bundle, svgNode, number, fmt, stageColors}) {

  function html(tag, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function table(parent, caption, headings, rows) {
    const el = html('table'), tr = html('tr');
    el.append(html('caption', caption));
    for (const name of headings) {
      const cell = html('th', name); cell.scope = 'col'; tr.append(cell);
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
  table($('mode-table'), 'Axial modes of the equal-mass chain, addressed at one end',
    ['Ions','Drive Ω (MHz)','Mode j','νⱼ (MHz)','ηⱼ'],
    bundle.axial.flatMap(p => p.omega.map((w,j) => [p.N,p.drive,j+1,w.toFixed(5),p.eta[j].toFixed(5)])));
  const text = (x,y,label,attrs={}) => svgNode('text',{x,y,'text-anchor':'middle',...attrs},label);
  const line = (x1,y1,x2,y2,stroke,attrs={}) => svgNode('line',{x1,y1,x2,y2,stroke,...attrs});
  const signed = d => (d > 0 ? '+' : d < 0 ? '−' : '') + String(+Math.abs(d).toPrecision(8));

  function chain(prefix, N) {
    const p = bundle.axial[N-1], select = $(prefix+'axial');
    select.replaceChildren();
    p.omega.forEach((v,j) => {
      const option = html('option', (j+1)+' · '+v.toFixed(3)+' MHz');
      option.value = String(j); select.append(option);
    });
    select.value = '0';
    select.onchange = () => {
      const j = Number(select.value), b = p.vectors[j], peak = Math.max(...b.map(Math.abs));
      const target = $(prefix+'chain'), w = Math.max(280, target.getBoundingClientRect().width);
      const h = 162, cx = w/2, cy = 84;
      const describe = N === 1 ? 'One ion moves along the trap axis.' : j === 0 ?
        'All ions move together.' : j === 1 ? 'The ends move in opposite directions.' : 'Arrows show relative motion along the trap.';
      const location = N === 1 ? 'One addressed magnesium-25 ion.' : N === 2 ?
        'Magnesium-25 at left carries the spin. Magnesium-26 is at right.' :
        'Magnesium-25 at left carries the spin. The other '+(N-1)+' ions are magnesium-26.';
      const svg = svgNode('svg',{viewBox:'0 0 '+w+' '+h,role:'img','aria-label':
        location+' Mode '+(j+1)+'. '+describe+' Relative amplitudes from left to right, '+b.map(x=>x.toFixed(3)).join(', ')+'.'});
      // Preserve Coulomb equilibrium spacing within each chain.
      const scale = Math.min(115, (w-92)/(2*p.positions[N-1] || 1));
      const points = p.positions.map(x => cx + x*scale);
      const r = Math.min(16, .247*(N===1?90:points[1]-points[0]), w/24);
      const start = points[0];
      for (let k=-Math.floor((w/2-5)/12); k<=Math.floor((w/2-5)/12); k++) {
        const x = cx+k*12;
        svg.append(line(x,cy-3,x,cy+(k%5?3:7),'#52808c',{'stroke-width':.8}));
      }
      svg.append(line(4,cy,w-4,cy,'#98c2cd',{'stroke-dasharray':'3 4'}));
      // Crossed laser beams, drawn with layered strokes so the single-file
      // page needs no external images or CSS resources.
      for (const sign of [-1,1]) {
        for (const [size,alpha] of [[17,.045],[9,.10],[4,.20],[1.5,.9]]) {
          svg.append(line(start+sign*39,19,start-sign*24,124,'#ffb964',{'stroke-width':size,opacity:alpha}));
        }
      }
      svg.append(text(start,12,'Laser drive',{fill:'#ffcf90','font-size':12}));
      if (N>1) svg.append(text((points[1]+points[N-1])/2,45,'²⁶Mg⁺',{fill:'#ceefff','font-size':15}));
      for (const [i,x] of points.entries()) {
        const color = i ? '#79cfe3' : '#ffba6b';
        const circle = (radius,fill,opacity=1,other={}) =>
          svg.append(svgNode('circle',{cx:x,cy,r:radius,fill,opacity,...other}));
        for(let k=9;k>0;k--) circle(r*(1+.22*k),color,.021*(10-k));
        if (i===0) circle(r*1.6,'none',.7,{stroke:color,'stroke-width':1});
        circle(r,i?'#2899bb':'#e48836');
        for(let k=10;k>0;k--) circle(r*k/11,color,.35,{cx:x-r*(10-k)/40,cy:cy-r*(10-k)/40});
        circle(.64*r,'#fff',.50,{cx:x-r*.15,cy:cy-r*.15});
        circle(.27*r,'#fff',.98,{cx:x-r*.27,cy:cy-r*.27});
        const dx = (b[i]/peak)*Math.min(38,(N===1?70:points[1]-points[0])*.65);
        if (Math.abs(dx)<.1) {
          svg.append(svgNode('circle',{cx:x,cy:125,r:2.5,fill:color}));
        } else {
          const s = Math.sign(dx), end = x+dx/2;
          svg.append(line(x-dx/2,125,end,125,color,{'stroke-width':2}),
            svgNode('path',{d:'M'+(end-5*s)+' 121 L'+end+' 125 L'+(end-5*s)+' 129',fill:'none',stroke:color,'stroke-width':2}));
        }
      }
      svg.append(text(Math.max(51,start),153,'²⁵Mg⁺ · spin',{fill:'#ffcf90','font-size':14}));
      if(N>1) svg.append(text(w-4,153,'Trap axis →',{fill:'#c6e4ec','text-anchor':'end','font-size':12}));
      target.replaceChildren(svg);
      $(prefix+'motion').textContent = describe+'  η'+String(j+1).replace(/[1-5]/g,v=>'₁₂₃₄₅'[v-1])+' = '+p.eta[j].toFixed(3);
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
    c.stages.forEach(({det,duration},i) => {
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
    for(let i=0;i<=nTicks;i++) svg.append(text(x(final*i/nTicks),183,compact(final*i/nTicks),{'text-anchor':i===nTicks?'end':i===0?'start':'middle'}));
    svg.append(text((right+left)/2,203,'Time (µs)'),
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
      const value = 'Stage '+(r.stage[i]+1)+' · '+fmt(r.t[i])+' µs · ⟨σz⟩ '+fmt(r.sz[i]);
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
    });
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
      wrap.append(head,svg);host.append(wrap);
    }
    host.append(html('p',(energy?'Energy / h (MHz) · Probability':'Frequency (MHz) · Power')+' per MHz · Bin width '+fmt(dx)+' MHz'));
  }
  function spectra(r,c,reset) {
    $('spectral-results').hidden=false;
    const dets = c.stages.map(s=>s.det);
    $('spectral-status').textContent = c.N+' '+(c.N===1?'ion':'ions')+' · '+dets.map(signed).join(' / ')+' MHz · '+
      (new Set(dets).size===3?'Scales match across detunings for each quantity.':'Equal detunings give identical spectra.');
    density(r,c,true); density(r,c,false);
    if(!reset)return;
    $('peak-table').replaceChildren();
    for(const [i,s] of r.spectra.entries()){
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
