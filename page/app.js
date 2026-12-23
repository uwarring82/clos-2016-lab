(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const bundle = JSON.parse($('bundle').textContent);
  function model(N, choice, site=0) {
    const end = bundle.axial[N-1];
    const p = site ? end.inner[site-1] : end;
    if (choice === 'legacy') return p.equal;
    if (choice === 'equal') return {...p.equal, eta:p.equalOpticalEta};
    return p;
  }
  const defaults = [16, 10, 6], maxima = [20, 20, 6];
  const example = [0,.7,-.7];
  let presetDrive = null;
  const stageColors = ['#08665f','#a5441a','#5b51a4'];
  const colors = ['#155f9c', '#9d367c', '#3c7422'];
  let worker = null, result = null, runConfig = null;
  const fmt = x => Number(x).toPrecision(4);
  const number = id => Number($(id).value);
  function numeric(id, label, value, min, max, step = 'any') {
    const wrap = document.createElement('label'); wrap.textContent = label;
    const input = document.createElement('input');
    Object.assign(input, {id, type:'number', value, step, required:true});
    if (min !== undefined) input.min = min;
    if (max !== undefined) input.max = max;
    const stage = id.match(/^(?:det|duration)-(\d)$/);
    if (stage) input.setAttribute('aria-label', 'Stage '+(+stage[1]+1)+' '+label);
    if (id.startsWith('mps-det-')) input.setAttribute('aria-label', 'MPS '+label+' detuning (MHz)');
    wrap.append(input); return wrap;
  }
  for (let i = 0; i < 3; i++) {
    const div = document.createElement('div'); div.className = 'stage';
    div.style.setProperty('--stage', stageColors[i]);
    const heading = document.createElement('h3'); heading.textContent = `Stage ${i + 1}`;
    div.append(heading, numeric(`det-${i}`, 'Δ (MHz)', example[i]), numeric(`duration-${i}`, 'Duration (µs)', (13 / (3 * bundle.presets[0].drive)).toFixed(4), 0.000001));
    $('stages').append(div);
  }
  function modeFields(j, type, nbar) {
    const target = $(`mode-fields-${j}`); target.replaceChildren();
    if (type === 'thermal') target.append(numeric(`nbar-${j}`, 'Mean occupation', nbar, 0));
    if (type === 'fock') target.append(numeric(`fock-${j}`, 'Fock n', 0, 0, number('cutoff'), '1'));
    if (type === 'coherent') target.append(numeric(`abs-${j}`, 'Amplitude |α|', 0, 0), numeric(`arg-${j}`, 'Phase arg α (rad)', 0));
  }
  function preset() {
    $('site').value='0';
    const N = number('ions'), p = model(N, $('mass').value,number('site'));
    if(presetDrive===null || example.every((_,i)=>number('det-'+i)===presetDrive))
      example.forEach((_,i)=>{ $('det-'+i).value=p.drive; });
    presetDrive=p.drive;
    for (let i = 0; i < 3; i++) $(`duration-${i}`).value = (13 / (3 * p.drive)).toFixed(4);
    Object.assign($('cutoff'), {value:defaults[N - 1], min:defaults[N - 1], max:maxima[N - 1]});
    $('preset-details').textContent = 'Drive Ω = '+p.drive+' MHz · '+N+' axial mode'+(N===1?'':'s')+
      (N===3?' · Three ions take about a minute or longer.':'');
    views.chain('',N);
    totalTime();
    $('modes').replaceChildren();
    for (let j = 0; j < N; j++) {
      const box = document.createElement('div'); box.className = 'mode';
      const label = document.createElement('label'); label.textContent = `Mode ${j + 1} state`;
      const select = document.createElement('select'); select.id = `mode-${j}`;
      for (const type of ['thermal', 'fock', 'coherent']) {
        const option = document.createElement('option'); option.value = type; option.textContent = type; select.append(option);
      }
      const fields = document.createElement('div'); fields.id = `mode-fields-${j}`;
      label.append(select); box.append(label, fields); $('modes').append(box);
      select.onchange = () => modeFields(j, select.value, p.nbar[j]);
      modeFields(j, 'thermal', p.nbar[j]);
    }
  }
  function config() {
    const N = number('ions'), p = model(N, $('mass').value,number('site'));
    return {N, spinSite:p.spinSite, massModel:$('mass').value, masses:p.masses, nc:number('cutoff'), omega:p.omega.slice(), eta:p.eta.slice(), drive:p.drive,
      stages:Array.from({length:3}, (_, i) => ({det:number(`det-${i}`), duration:number(`duration-${i}`)})),
      spin:{theta:number('theta'), phi:number('phi')}, samples:number('samples'),
      modes:Array.from({length:N}, (_, j) => {
        const type = $(`mode-${j}`).value;
        if (type === 'thermal') return {type, nbar:number(`nbar-${j}`)};
        if (type === 'fock') return {type, n:number(`fock-${j}`)};
        return {type, abs:number(`abs-${j}`), arg:number(`arg-${j}`)};
      })};
  }
  function chosenSpin() {
    $('spin-state').textContent = `Chosen initial spin: θ = ${$('theta').value}, φ = ${$('phi').value} rad${number('theta') === Math.PI ? ' (DOWN)' : number('theta') === 0 ? ' (UP)' : ''}.`;
  }
  function totalTime() {
    const t = example.reduce((sum,_,i)=>sum+number('duration-'+i),0);
    $('duration').textContent = fmt(t)+' µs total';
  }
  function changed() {
    totalTime();
    $('pending').hidden = !runConfig || JSON.stringify(config())===JSON.stringify(runConfig);
  }
  function busy(value) {
    $('run').disabled = value; $('stop').disabled = !value;
    $('download').disabled = value || !result;
    $('negativity').disabled = value || !result || !worker;
    $('neg-time').disabled = value || !result || !worker;
  }
  function terminate() { if (worker) worker.terminate(); worker = null; }
  function error(message) {
    terminate(); busy(false); $('status').textContent = `Error: ${message}`;
    if (!result) { $('trace').replaceChildren(); $('spectral-status').textContent='Run again to calculate the spectra.'; }
  }
  function createWorker() {
    const url = URL.createObjectURL(new Blob([bundle.worker], {type:'text/javascript'}));
    try { return new Worker(url); } finally { URL.revokeObjectURL(url); }
  }
  const svgNS = 'http://www.w3.org/2000/svg';
  function svgNode(name, attrs, text) {
    const el = document.createElementNS(svgNS, name);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    if (text !== undefined) el.textContent = text;
    return el;
  }
  const views = setupViews({$,model,bundle,svgNode,number,fmt,stageColors});
  function niceStep(span) {
    const raw = span / 4, power = 10 ** Math.floor(Math.log10(raw || 1));
    return [1, 2, 2.5, 5, 10].find(v => v * power >= raw) * power;
  }
  const tick = value => String(Number(value.toPrecision(10)));
  function plot(id, curves, label) {
    const width = $(id).getBoundingClientRect().width;
    if (!width) return;
    const svg = svgNode('svg', {viewBox:`0 0 ${width} 210`, width, height:210, role:'img', 'aria-label':label});
    const start = result.t[0], end = result.t[result.t.length - 1];
    const low = id === 'spin-plot' ? -1 : 0;
    let high = 1, step = id === 'spin-plot' ? .5 : .25;
    if (id === 'occupation-plot') {
      let peak = 0;
      for (const curve of curves) for (const v of curve.values) if (Number.isFinite(v)) peak = Math.max(peak, v);
      step = niceStep(peak || 1); high = Math.max(step, Math.ceil(peak / step) * step);
    }
    const right = width - 20;
    const x = t => 48 + (t - start) / (end - start || 1) * (right - 48);
    const y = v => 166 - (v - low) / (high - low) * 143;
    for (let i = 0; i <= Math.round((high - low) / step); i++) {
      const value = low + step * i, yy = y(value);
      svg.append(svgNode('line', {x1:48, x2:right, y1:yy, y2:yy, stroke:'#dce3e7'}),
        svgNode('text', {x:44, y:yy + 4, 'text-anchor':'end', 'font-size':11}, tick(value)));
    }
    const timeStep = niceStep(end - start);
    for (let i = Math.ceil(start / timeStep); i * timeStep <= end; i++) {
      const t = i * timeStep;
      svg.append(svgNode('text', {x:x(t), y:184, 'text-anchor':'middle', 'font-size':11}, tick(t)));
    }
    let boundary = 0;
    runConfig.stages.forEach((stage, i) => {
      const span=x(stage.duration)-x(0);
      if (span>14) svg.append(svgNode('text', {x:x(boundary + stage.duration / 2), y:13, 'text-anchor':'middle', 'font-size':11}, span>56?'Stage '+(i+1):String(i+1)));
      boundary += stage.duration;
      if (i < 2) svg.append(svgNode('line', {class:'stage-boundary', x1:x(boundary), x2:x(boundary), y1:19, y2:166, stroke:'#526570', 'stroke-dasharray':'4 3'}));
    });
    curves.forEach((curve, i) => {
      const points = []; let pen = false;
      curve.values.forEach((v, j) => {
        if (!Number.isFinite(v)) {pen = false; return;}
        points.push(`${pen ? 'L' : 'M'}${x(result.t[j]).toFixed(2)},${y(v).toFixed(2)}`); pen = true;
      });
      svg.append(svgNode('path', {d:points.join(' '), fill:'none', stroke:colors[i], 'stroke-width':1.8, 'stroke-dasharray':['none','7 3','2 3'][i]}));
    });
    svg.append(svgNode('text', {x:(48 + right) / 2, y:205, 'text-anchor':'middle', 'font-size':12}, 'Time (µs)'));
    $(id).replaceChildren(svg);
  }
  function flags(id, curves) {
    $(id).replaceChildren();
    curves.forEach((curve, i) => {
      const flag = result.flags[curve.key];
      const checked = runConfig.nc >= 3 && flag && Number.isFinite(flag.diff) && ['green','amber','red'].includes(flag.level);
      const span = document.createElement('span'); span.className = `flag ${checked ? flag.level : 'red'}`;
      const pattern = curves.length===1 ? '' : [' solid',' dashed',' dotted'][i];
      span.textContent = `${curve.label}${pattern}: ${checked ? `${flag.level}, cutoff change ${fmt(flag.diff)}` : 'red, not checked'}`;
      span.style.borderLeft = `5px solid ${colors[i]}`; $(id).append(span);
    });
  }
  function draw(resize = false) {
    views.signal('', result, runConfig, !resize);
    if (result.spectra) views.spectra(result,runConfig,!resize);
    const check = result.flags.sz;
    $('trace-check').textContent = runConfig.N+' ion'+(runConfig.N===1?'':'s')+' · '+
      (check.diff===null?'Cutoff change unchecked':'Maximum spin-z change with cutoff '+fmt(check.diff)+' ('+check.level+')');
    $('trace-check').className=check.level==='green'?'':check.level;
    const windowText = `${fmt(result.t[0])}–${fmt(result.t[result.t.length - 1])} µs`;
    $('window').textContent = `Common time window: ${windowText}; ${result.t.length} sampled times.`;
    const modes = runConfig.modes.map((m, j) => `mode ${j + 1}: ${m.type === 'thermal' ? `thermal, mean occupation ${fmt(m.nbar)}` : m.type === 'fock' ? `Fock state ${m.n}` : `coherent, amplitude ${fmt(m.abs)}, phase ${fmt(m.arg)} rad`}`).join('; ');
    $('run-state').textContent = `Displayed run: ${runConfig.N} ion(s), nc = ${runConfig.nc}. Initial spin θ = ${runConfig.spin.theta}, φ = ${runConfig.spin.phi} rad. ${modes}.`;
    const retained = document.createElement('span');
    retained.className = `flag ${['green','amber','red'].includes(result.retained.level) ? result.retained.level : 'red'}`;
    retained.textContent = `Retained population: ${fmt(result.retained.value)} (${result.retained.level}). Amber below 0.99; red below 0.95.`;
    $('retained').replaceChildren(retained);
    const spin = ['sx','sy','sz'].map(key => ({key, label:key, values:result[key]}));
    const occupations = result.occupation.map((values, j) => ({key:`occupation.${j}`, label:`mode ${j + 1}`, values}));
    const entropy = [{key:'spinEntropy', label:'entropy', values:result.spinEntropy}];
    $('entropy-title').textContent = result.pure ? 'Spin entropy / entanglement (bits)' : 'Spin entropy (bits)';
    for (const [name, curves] of [['spin',spin], ['occupation',occupations], ['entropy',entropy]]) {
      plot(`${name}-plot`, curves, name === 'entropy' ? $('entropy-title').textContent : name); flags(`${name}-flags`, curves);
    }
    for (const key of ['x','y','z']) {
      const curves = [{key:`distance.${key}`, label:`D${key}`, values:result.distance[key]}];
      plot(`distance-${key}-plot`, curves, `Trace distance +${key} / −${key}`); flags(`distance-${key}-flags`, curves);
      $(`backflow-${key}`).textContent = `Summed increases: ${fmt(result.backflow[key])} on ${windowText} (lower bound).`;
    }
    $('bound').textContent = `Largest pairwise sum: ${fmt(Math.max(result.backflow.x,result.backflow.y,result.backflow.z))}; lower bound on ${windowText}.`;
    if (resize) return;
    $('neg-time').replaceChildren();
    result.t.forEach((t, i) => {const option = document.createElement('option'); option.value = i; option.textContent = `${fmt(t)} µs (sample ${i})`; $('neg-time').append(option);});
    $('neg-time').value = String(result.t.length - 1);
  }
  const resize = new ResizeObserver(() => {
    $('axial').onchange();
    if (result) draw(true);
  });
  resize.observe($('trace'));
  resize.observe($('spin-plot'));
  $('more').ontoggle = () => {if ($('more').open && result) draw(true);};
  $('bins').onchange = $('extent').onchange = () => {if(result)views.spectra(result,runConfig,false);};
  $('parameters').oninput = event => {if (event.target.tagName !== 'SELECT') changed();};
  $('parameters').onchange = changed;
  for (const id of ['parameters','mps-form']) {
    $(id).addEventListener('invalid', event => {
      const field = event.target.closest('details');
      if (field) field.open = true;
    }, true);
  }
  $('reset').onclick = () => {
    $('mass').value='mixed'; $('ions').value='2'; $('theta').value='0'; $('phi').value='0'; $('samples').value='300';
    presetDrive=null;
    preset();chosenSpin();changed();
  };
  $('resonant').onclick=()=>{
    example.forEach((_,i)=>{ $('det-'+i).value=0; });
    changed();
  };
  $('three-stages').onclick=()=>{
    example.forEach((v,i)=>{ $('det-'+i).value=v; });
    changed();
  };
  $('parameters').onsubmit = event => {
    event.preventDefault(); if (!$('parameters').reportValidity()) return;
    terminate(); result = null; runConfig = config(); busy(true);
    $('pending').hidden = true;
    $('progress').value = 0; $('status').textContent = 'Calculating locally…';
    $('record-status').textContent = 'Includes settings, time series, spectral lines, engine version and result SHA-256.';
    const computing=document.createElement('p'); computing.textContent='Calculating the spin trace…';
    $('trace').replaceChildren(computing); $('probe').hidden=true; $('trace-check').textContent='';
    $('spectral-results').hidden=true;
    $('spectral-status').textContent='Calculating the spectra…';
    document.querySelectorAll('.plot,.flags').forEach(el => el.replaceChildren());
    for (const id of ['retained','window','run-state','backflow-x','backflow-y','backflow-z','bound']) $(id).textContent = '';
    $('neg-value').textContent = 'Spin versus all modes, calculated on request.';
    $('entropy-title').textContent = 'Spin entropy (bits)';
    try {
      worker = createWorker();
      const current = worker;
      worker.onerror = event => {if (worker === current) error(event.message || 'Worker failed.');};
      worker.onmessage = event => {
        if (worker !== current) return;
        const data = event.data;
        try {
          if (data.type === 'progress') {
            $('progress').value = Math.max(0, Math.min(1, data.fraction));
            $('status').textContent=data.fraction < .5 ? 'Calculating the spin and spectra…' : 'Checking a smaller cutoff…';
          }
          if (data.type === 'result') {
            result = data.result; draw(); $('progress').value = 1; busy(false);
            $('status').textContent = bundle.stub ? 'Development run complete — made-up stub data.' : 'Run complete. Explore the trace or compare spectra.';
          }
          if (data.type === 'negativity') {
            $('neg-value').textContent = `Logarithmic negativity at ${fmt(result.t[data.sampleIndex])} µs: ${fmt(data.value)}.`;
            busy(false); $('status').textContent = 'Negativity complete.';
          }
          if (data.type === 'error') error(data.message);
        } catch (e) { error(e.message); }
      };
      worker.postMessage({type:'run', config:runConfig});
    } catch (e) { error(e.message); }
  };
  $('stop').onclick = () => {
    terminate(); busy(false); $('status').textContent = 'Stopped. Worker terminated.';
    if (!result) { $('trace').replaceChildren(); $('spectral-status').textContent='Stopped. Run again to calculate the spectra.'; }
  };
  $('negativity').onclick = () => {
    if (!result || !worker) return;
    busy(true); $('status').textContent = 'Calculating negativity in a worker…';
    worker.postMessage({type:'negativity', sampleIndex:number('neg-time')});
  };
  $('ions').onchange = preset;
  $('site').onchange = $('mass').onchange = () => { views.chain('',number('ions')); changed(); };
  $('cutoff').onchange = () => {for (let j = 0; j < number('ions'); j++) if ($(`fock-${j}`)) $(`fock-${j}`).max = number('cutoff');};
  $('theta').oninput = chosenSpin; $('phi').oninput = chosenSpin;
  $('build-warning').hidden = !bundle.stub;
  preset(); chosenSpin();
  function save(filename, record) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(record, null, 2) + '\n'], {type:'application/json'}));
    const link = document.createElement('a'); link.href = url; link.download = filename;
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const benchmarks = setupComparison({$,bundle,save,svgNode});
  setupMPS({$, benchmarks, model, views, number, numeric, bundle, fmt, example, createWorker, save});
  $('more').open = location.hash === '#more';
  document.querySelectorAll('a[href="#more"]').forEach(link => {
    link.onclick = () => { $('more').open = true; };
  });
  const followLink = () => {
    if(location.hash==='#more') $('more').open = true;
  };
  window.addEventListener('hashchange',followLink);
  // Start the illustrative two-ion example once. Subsequent runs are explicit.
  window.addEventListener('load', () => {
    if (['','#more','#spectra','#experiment','#parameters'].includes(location.hash) && !runConfig && number('ions')===2) $('parameters').requestSubmit();
  },{once:true});
  // Record export is independent of the numerical engine.
  $('download').onclick = async () => {
    if (!result) return;
    const snapshot = JSON.parse(JSON.stringify(result, (_, value) => ArrayBuffer.isView(value) ? Array.from(value) : value));
    const snapshotConfig = runConfig;
    try {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(snapshot)));
      const record = {release:bundle.release, config:snapshotConfig, result:snapshot, engineVersion:bundle.engineVersion,
        resultSha256:Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')};
      save('spin-phonon-run.json',record);
      $('record-status').textContent = 'Run record download requested.';
    } catch (e) { $('record-status').textContent = `Download unavailable: ${e.message}`; }
  };
})();
