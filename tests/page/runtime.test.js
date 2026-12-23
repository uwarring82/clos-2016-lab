'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const {Worker: Thread} = require('node:worker_threads');
const {webcrypto, createHash} = require('node:crypto');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const html = fs.readFileSync(path.join(root, 'docs/index.html'), 'utf8');
const bundle = JSON.parse(html.match(/<script id="bundle" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const app = html.match(/<script>([\s\S]*?)<\/script>/)[1];

// Small DOM double for controller tests. It does not claim layout or browser coverage.
function harness(source = bundle.worker) {
  const elements = new Map(), blobs = new Map(), workers = [], downloads = [];
  let width = 520, resize;
  class Element {
    constructor(tag) {this.tag = tag; this.children = []; this.value = ''; this.style = {setProperty(k,v){this[k]=v;}}; this.disabled = false; this.textContent = '';}
    set id(id) {this._id = id; elements.set(id, this);} get id() {return this._id;}
    append(...children) {this.children.push(...children); if(this.tag === 'select' && !this.value && this.children.length) this.value = this.children[0].value;}
    replaceChildren(...children) {this.children = children;}
    setAttribute(k,v) {this[k] = String(v);}
    addEventListener() {}
    reportValidity() {return true;}
    getBoundingClientRect() {return {width};}
    click() {if (this.download) downloads.push(blobs.get(this.href));}
    remove() {}
  }
  for (const match of html.matchAll(/<([\w-]+)\b([^>]*\bid="([^"]+)"[^>]*)>/g)) {
    const el = new Element(match[1]); el.id = match[3];
    for (const a of match[2].matchAll(/([\w-]+)="([^"]*)"/g)) el[a[1] === 'class' ? 'className' : a[1]] = a[2];
  }
  elements.get('ions').value = '2';
  elements.get('mps-n').value = '4';
  elements.get('mass').value = elements.get('mps-mass').value = 'mixed';
  elements.get('protocol').value = 'a';
  elements.get('solver').value = 'mps';
  elements.get('mps-start').value = 'thermal';
  elements.get('bins').value = '80';
  elements.get('extent').value = 'main';
  elements.get('bundle').textContent = JSON.stringify({...bundle, worker:source});
  const document = {getElementById:id => elements.get(id), createElement:tag => new Element(tag),
    createElementNS:(_,tag) => new Element(tag), body:new Element('body'),
    querySelectorAll:sel => sel.startsWith('a[') ? [] : [...elements.values()].filter(e => ['plot','flags'].includes(e.className))};
  class LocalBlob {constructor(parts) {this.text = parts.join('');}}
  const URL = {createObjectURL:blob => {const id = `blob:${blobs.size}`; blobs.set(id, blob); return id;}, revokeObjectURL:() => {}};
  class Worker {
    constructor(url) {
      this.thread = new Thread(`const {parentPort} = require('node:worker_threads'); const self = {postMessage:m=>parentPort.postMessage(m)};\n${blobs.get(url).text}\nparentPort.on('message', data=>self.onmessage({data}));`, {eval:true});
      this.thread.on('message', data => this.onmessage?.({data}));
      this.thread.on('error', error => this.onerror?.(error)); workers.push(this);
    }
    postMessage(data) {this.lastMessage = data; this.thread.postMessage(data);}
    terminate() {this.terminated = true; this.thread.terminate();}
  }
  vm.runInNewContext(app, {document, Worker, URL, Blob:LocalBlob, crypto:webcrypto, TextEncoder,
    window:{addEventListener(){}},location:{hash:''},
    ResizeObserver:class {constructor(callback) {resize ??= callback;} observe() {}},
    setTimeout:fn => fn(), console});
  const $ = id => elements.get(id);
  return {$, workers, downloads, resize:w => {width = w; resize();}, run:() => $('parameters').onsubmit({preventDefault(){}}),
    close:() => workers.forEach(w=>w.terminate())};
}
async function until(predicate, timeout=240000) {
  const end = Date.now()+timeout;
  while (!predicate()) {if (Date.now()>end) throw Error('Timed out'); await new Promise(resolve=>setTimeout(resolve,10));}
}

test('C1/C5/C6: default run, presets, flags, common axes and pure-state labels', async () => {
  const h = harness();
  try {
    assert.equal(Number(h.$('duration-0').value), Number((13 / (3 * bundle.presets[1].drive)).toFixed(4)));
    for (const N of [1,2,3]) {
      h.$('duration-0').value = '0.1234';
      h.$('ions').value = String(N); h.$('ions').onchange();
      assert.equal(Number(h.$('cutoff').value), [16,10,6][N-1]);
      assert.equal(Number(h.$('cutoff').max), [20,20,6][N-1]);
      for (let i = 0; i < 3; i++) {
        assert.equal(Number(h.$(`duration-${i}`).value), Number((13 / (3 * bundle.presets[N-1].drive)).toFixed(4)));
        assert.equal(Number(h.$(`det-${i}`).value), bundle.presets[N-1].drive);
      }
      h.run(); await until(()=>!h.$('run').disabled);
      assert.match(h.$('status').textContent, /complete/i);
      const config = JSON.parse(JSON.stringify(h.workers.at(-1).lastMessage.config));
      assert.deepEqual(config.omega, bundle.presets[N-1].omega);
      assert.equal(config.massModel,'mixed');
      assert.deepEqual(config.masses,bundle.axial[N-1].masses);
      assert.equal(h.$('metrics').children[0].children[2].children.length,1);
      assert.equal(config.spin.theta, 0);
      assert.equal(config.modes.length, N);
      assert.deepEqual(config.modes.map(m=>m.nbar), bundle.presets[N-1].nbar);
      assert.equal(h.$('entropy-title').textContent, 'Spin entropy (bits)');
      assert.equal(h.$('spectral-results').hidden, false);
      for(const id of ['energies','gaps']) assert.equal(h.$(id).children.filter(e=>e.className==='density').length,1);
      for(const id of ['energy-bin-0','gap-bin-0']) {
        const probe=h.$(id);
        probe.value='79'; probe.oninput();
        assert.match(probe['aria-valuetext'], /MHz/);
      }
      assert.equal(h.$('axial').children.length,N);
      assert.ok(h.$('trace').children.length);
      assert.equal(h.$('peak-table').children.length,1);
      assert.equal(Number(h.$('neg-time').value), h.$('neg-time').children.length - 1);
      assert.doesNotMatch(h.$('run-state').textContent, /[{}\[\]]/);
      const names = ['spin','occupation','entropy','distance-x','distance-y','distance-z'];
      let reds = 0;
      for (const name of names) {
        const svg = h.$(`${name}-plot`).children[0];
        assert.equal(svg.viewBox, '0 0 520 210');
        assert.equal(svg.children.filter(e=>e.class === 'stage-boundary').length, 2);
        const ticks = svg.children.filter(e=>e.tag === 'text' && e['text-anchor'] === 'end').map(e=>Number(e.textContent));
        assert.equal(ticks[0], name === 'spin' ? -1 : 0);
        if (name !== 'occupation') assert.equal(ticks.at(-1), 1);
        else assert.ok(ticks.at(-1) > 0);
        for (const flag of h.$(`${name}-flags`).children) {assert.match(flag.textContent, /cutoff change|not checked/); if (flag.className.includes('red')) reds++;}
      }
      assert.equal(h.$('occupation-flags').children.length, N);
      if (bundle.stub) assert.ok(reds > 0);
      assert.match(h.$('bound').textContent, /lower bound on/);
      h.$('neg-time').value = '7';
      h.resize(332); // 390px viewport minus page and card padding/borders.
      assert.equal(h.$('neg-time').value, '7');
      for (const name of names) {
        const svg = h.$(`${name}-plot`).children[0];
        assert.equal(svg.viewBox, '0 0 332 210');
        for (const text of svg.children.filter(e=>e.tag === 'text')) assert.ok(Number(text['font-size']) >= 10);
      }
      h.resize(520);
    }
    h.$('ions').value = '1'; h.$('ions').onchange();
    h.$('duration-0').value = '0.1234';
    h.$('mode-0').value = 'fock'; h.$('mode-0').onchange(); h.run();
    await until(()=>!h.$('run').disabled);
    assert.match(h.$('entropy-title').textContent, /entanglement/);
    assert.equal(h.workers.at(-1).lastMessage.config.stages[0].duration, 0.1234);
    h.$('neg-time').value = '7'; h.$('negativity').onclick();
    await until(()=>!h.$('run').disabled);
    assert.equal(h.workers.at(-1).lastMessage.sampleIndex, 7);
    assert.match(h.$('neg-value').textContent, /Logarithmic negativity at/);
    await h.$('download').onclick();
    const record = JSON.parse(h.downloads[0].text);
    assert.equal(record.engineVersion, bundle.engineVersion);
    assert.deepEqual(record.release,bundle.release);
    assert.equal(record.config.modes[0].type, 'fock');
    assert.equal(record.resultSha256, createHash('sha256').update(JSON.stringify(record.result)).digest('hex'));
    const validate = value => execFileSync(process.env.PYTHON || 'python3', [path.join(root, 'tools/validate_record.py')], {input:JSON.stringify(value), stdio:['pipe','pipe','pipe']});
    assert.match(validate(record).toString(), /validates/);
    const broken = structuredClone(record); broken.result.distance.x[0] = 'invalid';
    assert.throws(() => validate(broken));
  } finally {h.close();}
});

test('C4: busy worker can be terminated; stale messages are ignored; restart works', async () => {
  const workerAdapter = fs.readFileSync(path.join(root,'page/worker.js'),'utf8');
  const h = harness(`function run(c,p){p(.1); if(c.N===3) while(true){}; throw Error('controlled failure');} function negativity(){}\n${workerAdapter}`);
  try {
    h.$('ions').value = '3'; h.$('ions').onchange(); h.run();
    await until(()=>h.$('progress').value === .1);
    const old = h.workers[0], start = Date.now(); h.$('stop').onclick();
    assert.ok(Date.now()-start < 1000); assert.ok(old.terminated);
    assert.equal(h.$('run').disabled, false); assert.equal(h.$('stop').disabled, true);
    old.onmessage({data:{type:'error', message:'stale'}}); assert.match(h.$('status').textContent, /^Stopped/);
    h.$('ions').value = '1'; h.$('ions').onchange(); h.run();
    await until(()=>!h.$('run').disabled); assert.match(h.$('status').textContent, /controlled failure/);
  } finally {h.close();}
});

test('worker does one run and only computes negativity on request', async () => {
  const posted=[], calls=[];
  const self = {postMessage:m=>posted.push(m)};
  vm.runInNewContext(fs.readFileSync(path.join(root,'page/worker.js'),'utf8'), {self,
    run:(c,p)=>{calls.push(['run',c]); p(.5); return {pure:false};},
    negativity:(c,i)=>{calls.push(['negativity',c,i]); return .25;}});
  await self.onmessage({data:{type:'run',config:{N:2}}});
  assert.equal(calls.length,1); assert.deepEqual(posted.map(m=>m.type),['progress','result']);
  await self.onmessage({data:{type:'negativity',sampleIndex:9}});
  assert.equal(calls[1][2],9); assert.equal(posted.at(-1).value,.25);
});

test('MPS worker is independent, permits longer chains, and records the physical preparation', async () => {
  const h=harness();
  try {
    h.$('mps-n').value='5'; h.$('mps-n').onchange();
    assert.equal(h.$('mps-axial').children.length,5);
    h.$('vacuum').onclick();
    h.$('vector').checked=true;
    h.$('mps-form').onsubmit({preventDefault(){}});
    await until(()=>!h.$('mps-run').disabled);
    assert.match(h.$('mps-status').textContent,/complete/i);
    assert.equal(h.$('mps-trace').children[0].role,'img');
    h.$('mps-save').onclick();
    const record = JSON.parse(h.downloads[0].text);
    assert.equal(record.config.N,5);
    assert.ok(record.config.modes.every(m=>m.type==='fock'&&m.n===0));
    assert.deepEqual(record.config.omega,bundle.axial[4].equal.omega);
    assert.deepEqual(record.config.eta,bundle.axial[4].equal.eta);
    assert.equal(record.config.massModel,'legacy');
    assert.deepEqual(record.release,bundle.release);
    assert.equal(record.result.refinement.sz.length,145);
    assert.ok(Math.abs(record.result.refinement.sz[144]-.14453455275448)<5e-7);
    assert.ok(record.result.vector.maxDifference<1e-5);
    assert.equal(record.result.sz.length,289);
    assert.equal(record.method,'pure-state-mps');
    assert.equal(record.engineVersion,bundle.mpsVersion);
    h.$('steps').value='48';
    h.$('mps-form').onsubmit({preventDefault(){}});
    await until(()=>!h.$('mps-run').disabled);
    assert.match(h.$('mps-diff').textContent,/145 shared/);
  } finally { h.close(); }
});

test('Thermal figure settings track drive and isotope choices. Switching preparations clears comparisons',async()=>{
  const h=harness();
  try {
    assert.equal(+h.$('periods').value,13);
    h.$('periods').value='.125';
    const submit=async()=>{
      h.$('mps-form').onsubmit({preventDefault(){}});
      await until(()=>!h.$('mps-run').disabled);
      assert.match(h.$('mps-status').textContent,/complete/i);
      h.$('mps-save').onclick();
      return JSON.parse(h.downloads.at(-1).text);
    };
    const a=await submit();
    assert.equal(a.method,'locally-purified-mps');
    assert.deepEqual(a.config.modes.map(m=>m.nbar),[.7,1,1,1]);
    assert.ok(a.config.stages.every(s=>s.det===0));
    assert.deepEqual(a.config.eta,bundle.axial[3].eta);
    assert.deepEqual([a.config.nc,a.config.bond,a.config.stepsPerPeriod],[10,12,48]);
    h.$('protocol').value='b'; h.$('mps-n').value='5'; h.$('mps-n').onchange();
    const b=await submit();
    assert.deepEqual(b.config.modes.map(m=>m.nbar),[.2,1,1.1,.7,2.3]);
    assert.ok(b.config.stages.every(s=>s.det===1.58));
    assert.ok(Math.abs(b.result.retained-.97981)<.00001);
    assert.equal(h.$('mps-diff').textContent,'');
    h.$('mps-mass').value='equal';h.$('mps-mass').onchange();
    const e=await submit();
    assert.deepEqual(e.config.eta,bundle.axial[4].equalOpticalEta);
    assert.equal(h.$('mps-diff').textContent,'');
    h.$('mps-start').value='excited';h.$('mps-start').onchange();
    const f=await submit();
    assert.ok(f.config.modes.every(m=>m.n===1));
    h.$('mps-n').value='1';h.$('mps-reset').onclick();
    const g=await submit();
    const slice=g.result.sz.filter((_,i)=>i>=48 && i%6===0);
    assert.equal(g.result.window.count,97);
    assert.equal(g.result.window.mean,slice.reduce((a,b)=>a+b)/97);
    assert.ok(g.result.window.sd>0);
    assert.equal(h.$('mps-diff').textContent,'');
  } finally { h.close(); }
});

test('Random-phase worker, reference matching and round trip of a portable comparison',async()=>{
  const h=harness(), $=h.$;
  try {
    $('case').value='4'; $('apply-case').onclick();
    $('solver').value='phase'; $('solver').onchange();
    $('draws').value='4';
    const submit=async()=>{
      $('mps-form').onsubmit({preventDefault(){}});
      await until(()=>!$('mps-run').disabled);
      assert.match($('mps-status').textContent,/complete/i);
      $('mps-save').onclick();
      return JSON.parse(h.downloads.at(-1).text);
    };
    const native=await submit();
    assert.equal(native.method,'random-phase');
    assert.equal(native.partial,false);
    assert.equal(native.referenceHash,bundle.benchmarks[4].referenceHash);
    assert.equal(native.result.draws,4);
    assert.equal(native.result.se.length,625);
    assert.ok(Number.isFinite(native.result.window.correctedVariance));
    assert.match($('match-info').textContent,/enumerated/);
    assert.equal($('export-which').value,'extra');
    $('export-run').onclick();
    const out=JSON.parse(h.downloads.at(-1).text);
    assert.equal(out.referenceHash,native.referenceHash);
    assert.equal(out.settings.draws,4);
    assert.deepEqual(out.uncertainty.values,native.result.se);
    assert.deepEqual(out.sz,native.result.sz);
    $('case').value='1'; $('case').onchange();
    assert.equal($('extra-key').hidden,true);
    const send=(value,size=50000)=>$('import-run').onchange({target:{files:[{size,text:async()=>JSON.stringify(value)}]}});
    await send(out,1000001);
    assert.match($('import-status').textContent,/1 MB/);
    await send({...out,referenceHash:'bad'});
    assert.match($('import-status').textContent,/Unknown reference/);
    assert.equal($('extra-key').hidden,true);
    await send(out);
    assert.equal($('case').value,'4');
    assert.match($('extra-key').textContent,/Imported/);
    $('clear-run').onclick();
    $('mps-site').value='1'; $('mps-site').onchange();
    const inward=await submit();
    assert.equal(inward.config.spinSite,1);
    assert.equal(inward.referenceHash,undefined);
    assert.match($('match-info').textContent,/No matching reference/);
    assert.equal($('extra-key').hidden,true);
    assert.equal($('mps-diff').textContent,'');
  } finally {h.close();}
});

test('Changing the number of ions updates site labels even if the option count stays fixed',()=>{
  const h=harness(), $=h.$;
  try {
    for(const [n,label] of [[3,/Center/],[4,/inward/],[2,/End/],[1,/Only ion/]]){
      $('mps-n').value=String(n); $('mps-n').onchange();
      assert.match($('mps-site').children.at(-1).textContent,label);
    }
  } finally {h.close();}
});
