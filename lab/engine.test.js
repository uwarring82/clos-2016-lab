const test=require('node:test'),assert=require('node:assert/strict');
const {run,negativity}=require('./engine.js');
const config=(extra={})=>({N:1,nc:5,omega:[.724],eta:[.54],drive:.73,spin:{theta:1.1,phi:.7},modes:[{type:'thermal',nbar:.4}],stages:[{det:.5,duration:.4},{det:-.3,duration:.6},{det:.8,duration:.8}],samples:19,...extra});
function close(a,b,tol=1e-10){assert.equal(a.length,b.length);a.forEach((v,i)=>assert.ok(Number.isFinite(v)&&Math.abs(v-b[i])<tol,`${i}: ${v} versus ${b[i]}`));}
const bloch=s=>[Math.sin(s.theta)*Math.cos(s.phi),Math.sin(s.theta)*Math.sin(s.phi),Math.cos(s.theta)];
function rotate(v,drive,det,t){const w=Math.hypot(drive,det),a=[drive/w,0,det/w],p=2*Math.PI*w*t,co=Math.cos(p),si=Math.sin(p),dot=a.reduce((s,x,i)=>s+x*v[i],0),cross=[-a[2]*v[1],a[2]*v[0]-a[0]*v[2],a[0]*v[1]];return v.map((x,i)=>x*co+cross[i]*si+a[i]*dot*(1-co));}
test('T1 analytic up spin and tabulated values',()=>{
 const c=config({eta:[0],spin:{theta:0,phi:0},stages:[{det:.5,duration:.25},{det:.5,duration:.75},{det:.5,duration:2}],samples:13}),r=run(c),W=Math.hypot(.73,.5);
 const analytic=t=>[.73*.5/W**2*(1-Math.cos(2*Math.PI*W*t)),-.73/W*Math.sin(2*Math.PI*W*t),(.5**2+.73**2*Math.cos(2*Math.PI*W*t))/W**2];
 r.t.forEach((t,i)=>close([r.sx[i],r.sy[i],r.sz[i]],analytic(t),1e-9));
 [[.25,.3823224643,-.8115627901,.4418092021],[1,.1168580247,.5463157836,.8293872839],[3,.7296004027,.6807569677,-.0652165879]].forEach(([t,...v])=>close(analytic(t),v,1e-9));
});
test('T2 and B4 mirrored detunings, thermal, Fock and coherent',()=>{
 for(const staged of [false,true])for(const mode of [{type:'thermal',nbar:.4},{type:'fock',n:1},{type:'coherent',abs:.8,arg:.3}]){
  const c=config({modes:[mode],spin:{theta:Math.PI,phi:0}});if(!staged)c.stages.forEach(s=>s.det=.5);
  const a=run(c),mirror=structuredClone(c);mirror.spin.theta=0;mirror.stages.forEach(s=>s.det=-s.det);if(mode.type==='coherent')mirror.modes[0].arg+=Math.PI;
  close(a.sz,run(mirror).sz.map(x=>-x));
 }
});
test('B1 equal stages equal uninterrupted evolution',()=>{
 const c=config({modes:[{type:'coherent',abs:.8,arg:.3}]});c.stages.forEach(s=>s.det=.5);
 const a=run(c),one=structuredClone(c);one.stages=[{det:.5,duration:1.8},{det:.5,duration:.1},{det:.5,duration:.1}];one.samples=21;
 const b=run(one);
 for(const key of ['sx','sy','sz','spinEntropy','norm'])close(a[key],a.t.map(t=>b[key][b.t.findIndex(x=>Math.abs(x-t)<1e-12)]));
 close(a.occupation[0],a.t.map(t=>b.occupation[0][b.t.findIndex(x=>Math.abs(x-t)<1e-12)]));
});
test('B3 eta zero composes analytic Bloch rotations',()=>{
 const c=config({eta:[0]}),r=run(c);
 r.t.forEach((t,i)=>{let v=bloch(c.spin),remaining=t;for(const s of c.stages){const dt=Math.max(0,Math.min(s.duration,remaining));v=rotate(v,c.drive,s.det,dt);remaining-=dt;}close([r.sx[i],r.sy[i],r.sz[i]],v,1e-9);});
});
test('B5 unit trace and conserved stage energy',()=>{
 const r=run(config());close(r.norm,r.t.map(()=>1));
 for(let s=0;s<3;s++){const e=r.stageEnergy.filter((_,i)=>r.stage[i]===s);assert.ok(e.length>=3);close(e,e.map(()=>e[0]),1e-9);}
 assert.ok(Math.abs(r.stageEnergy[0]-r.stageEnergy.at(-1))>1e-3);
});
test('B6 eta zero preserves Fock and truncated coherent occupation',()=>{
 for(const mode of [{type:'fock',n:2},{type:'coherent',abs:1.2,arg:.8}]){
  const c=config({eta:[0],modes:[mode]}),r=run(c);let expected=mode.n;
  if(mode.type==='coherent'){let p=Math.exp(-(mode.abs**2)),mass=p,moment=0;for(let i=1;i<=c.nc;i++){p*=mode.abs**2/i;mass+=p;moment+=i*p;}expected=moment/mass;assert.ok(Math.abs(r.retained.value-mass)<1e-12);assert.ok(Math.abs(expected-mode.abs**2)<(c.nc+1)*(1-mass)/mass);}
  close(r.occupation[0],r.t.map(()=>expected));assert.equal(r.pure,true);assert.ok(negativity(c,2)<1e-10);
 }
});
test('trust flags computed; deliberately small cutoff turns red',()=>{
 const c=config({nc:3,modes:[{type:'thermal',nbar:3}]}),r=run(c),low=run({...c,nc:1});
 for(const key of ['sx','sy','sz','spinEntropy']){const diff=Math.max(...r[key].map((x,i)=>Math.abs(x-low[key][i])));assert.ok(Math.abs(r.flags[key].diff-diff)<1e-14);assert.equal(r.flags[key].level,diff<.01?'green':diff<.05?'amber':'red');}
 assert.ok(Object.values(r.flags).some(f=>f.level==='red'&&f.diff>=.05));assert.equal(r.retained.level,'red');
 for(const f of Object.values(low.flags)){assert.equal(f.level,'red');assert.equal(f.diff,null);assert.equal(f.reason,'not checked');}
});
test('progress, default spin, purity, boundaries and invalid inputs',()=>{
 const c=config();delete c.spin;const progress=[],r=run(c,x=>progress.push(x));assert.ok(Math.abs(r.sz[0]+1)<1e-12);assert.equal(r.pure,false);assert.equal(progress.at(-1),1);assert.ok(progress.length>=6);assert.ok(progress.every((x,i)=>x>=0&&x<=1&&(!i||x>=progress[i-1])));assert.ok(r.t.includes(.4)&&r.t.includes(1));assert.equal(r.stage[r.t.indexOf(.4)],1);
 for(const extra of [{N:4},{nc:0},{samples:1},{eta:[NaN]},{modes:[{type:'fock',n:6}]}])assert.throws(()=>run(config(extra)));
 assert.throws(()=>negativity(c,-1));
});
test('classic concatenated worker format',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),context=vm.createContext({});
 vm.runInContext(['../explorer/eigen.js','../explorer/hermitian.js','engine.js'].map(p=>fs.readFileSync(require('node:path').join(__dirname,p),'utf8')).join('\n'),context);
 context.c=config({nc:2,samples:3});const r=vm.runInContext('run(c)',context);close(r.sz,run(context.c).sz);
});
