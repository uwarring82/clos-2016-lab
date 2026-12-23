// Offline finite-box dynamics, MHz and microseconds. AI-authored; see PROVENANCE.md.
if (typeof module !== 'undefined') {
  const fs=require('node:fs'),vm=require('node:vm');
  if(typeof eigen==='undefined')vm.runInThisContext(fs.readFileSync(__dirname+'/../explorer/eigen.js','utf8'));
  if(typeof hermitianValues==='undefined')vm.runInThisContext(fs.readFileSync(__dirname+'/../explorer/hermitian.js','utf8'));
}
const labZeros=n=>new Float64Array(n);
function labConfig(input){
  const c={...input,nc:input.nc??[0,16,10,6][input.N],spin:input.spin??{theta:0,phi:0},samples:input.samples??300};
  const f=Number.isFinite;
  if(![1,2,3].includes(c.N)||!Number.isInteger(c.nc)||c.nc<1||c.nc>[0,20,20,6][c.N]||!f(c.drive)||!Number.isInteger(c.samples)||c.samples<2||c.samples>2001||!f(c.spin.theta)||!f(c.spin.phi)||!Array.isArray(c.stages)||c.stages.length!==3||c.stages.some(s=>!f(s.det)||!f(s.duration)||s.duration<=0)||[c.omega,c.eta,c.modes].some(a=>!Array.isArray(a)||a.length!==c.N)||c.omega.some(x=>!f(x)||x<=0)||c.eta.some(x=>!f(x)))throw Error('Invalid config');
  for(const m of c.modes)if(m.type==='thermal'?!f(m.nbar)||m.nbar<0:m.type==='fock'?!Number.isInteger(m.n)||m.n<0||m.n>c.nc:m.type==='coherent'?!f(m.abs)||m.abs<0||!f(m.arg):true)throw Error('Invalid mode');
  return c;
}
function labDisplacement(q,eta){
  const m=q+30,a=labZeros(m*m),out=labZeros(q*q);
  for(let i=1;i<m;i++)a[(i-1)*m+i]=Math.sqrt(i);
  const {values:w,vectors:v}=eigen(a,m);
  for(let i=0;i<q;i++)for(let j=0;j<q;j++)for(let k=0;k<m;k++)out[i*q+j]+=v[i*m+k]*v[j*m+k]*Math.cos(eta*w[k]+(j-i)*Math.PI/2);
  return out;
}
// V^T A V, using contiguous inner loops; V is real orthogonal.
function labTransform(a,v,n){
  if(!a.some(x=>x!==0))return labZeros(n*n);
  const tmp=labZeros(n*n),out=labZeros(n*n);
  for(let i=0;i<n;i++)for(let k=0;k<n;k++){const x=a[i*n+k];if(x===0)continue;for(let j=0;j<n;j++)tmp[i*n+j]+=x*v[k*n+j];}
  for(let k=0;k<n;k++)for(let i=0;i<n;i++){const x=v[k*n+i];if(x===0)continue;for(let j=0;j<n;j++)out[i*n+j]+=x*tmp[k*n+j];}
  return out;
}
function labTranspose(v,n){const a=labZeros(n*n);for(let i=0;i<n;i++)for(let j=0;j<n;j++)a[i*n+j]=v[j*n+i];return a;}
function labPhase(r,e,t,n){
  const re=labZeros(n*n),im=labZeros(n*n);
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){const k=i*n+j,p=-2*Math.PI*(e[i]-e[j])*t,co=Math.cos(p),si=Math.sin(p);re[k]=r.re[k]*co-r.im[k]*si;im[k]=r.re[k]*si+r.im[k]*co;}
  return {re,im};
}
function labSetup(c){
  const q=c.nc+1,d=q**c.N,n=2*d,digits=Array.from({length:c.N},(_,j)=>Int32Array.from({length:d},(_,i)=>Math.floor(i/q**(c.N-1-j))%q));
  let retained=1,pure=true;
  const local=c.modes.map(m=>{
    const re=labZeros(q*q),im=labZeros(q*q);let mass=0;
    if(m.type==='coherent'){
      const p=labZeros(q);p[0]=Math.exp(-m.abs*m.abs);for(let i=1;i<q;i++)p[i]=p[i-1]*m.abs*m.abs/i;mass=p.reduce((a,b)=>a+b,0);
      for(let i=0;i<q;i++)for(let j=0;j<q;j++){const angle=(i-j)*(m.arg-Math.PI/2),a=Math.sqrt(p[i]*p[j])/mass;re[i*q+j]=a*Math.cos(angle);im[i*q+j]=a*Math.sin(angle);}
    }else{
      for(let i=0;i<q;i++){const p=m.type==='fock'?+(i===m.n):(m.nbar/(1+m.nbar))**i/(1+m.nbar);re[i*q+i]=p;mass+=p;}
      if(m.type==='thermal'&&m.nbar>0)pure=false;for(let i=0;i<q;i++)re[i*q+i]/=mass;
    }
    retained*=mass;return {re,im};
  });
  if(!(retained>0)||!Number.isFinite(retained))throw Error('Initial box has zero representable weight');
  // Four Hermitian operators I/2, sx/2, sy/2, sz/2 tensor the same mode state.
  const rho=Array.from({length:4},()=>({re:labZeros(n*n),im:labZeros(n*n)}));
  for(let i=0;i<d;i++)for(let j=0;j<d;j++){
    let x=1,y=0;for(let k=0;k<c.N;k++){const a=digits[k][i]*q+digits[k][j],u=local[k].re[a],v=local[k].im[a];[x,y]=[x*u-y*v,x*v+y*u];}
    for(let s=0;s<2;s++)for(let t=0;t<2;t++){const k=(s*d+i)*n+t*d+j;
      if(s===t){rho[0].re[k]=x/2;rho[0].im[k]=y/2;rho[3].re[k]=(1-2*s)*x/2;rho[3].im[k]=(1-2*s)*y/2;}
      else{rho[1].re[k]=x/2;rho[1].im[k]=y/2;rho[2].re[k]=(1-2*s)*y/2;rho[2].im[k]=-(1-2*s)*x/2;}
    }
  }
  const ds=c.eta.map(e=>labDisplacement(q,e)),base=labZeros(n*n),ops=Array.from({length:4+c.N},()=>({re:labZeros(n*n),im:labZeros(n*n)}));
  for(let i=0;i<n;i++){const a=i%d,s=Math.floor(i/d);let en=0;for(let j=0;j<c.N;j++){en+=c.omega[j]*digits[j][a];ops[4+j].re[i*n+i]=digits[j][a];}base[i*n+i]=en;ops[0].re[i*n+i]=1;ops[3].re[i*n+i]=1-2*s;ops[1].re[i*n+(1-s)*d+a]=1;ops[2].im[i*n+(1-s)*d+a]=2*s-1;}
  for(let i=0;i<d;i++)for(let j=0;j<d;j++){let x=c.drive/2;for(let k=0;k<c.N;k++)x*=ds[k][digits[k][i]*q+digits[k][j]];base[i*n+d+j]=base[(d+j)*n+i]=x;}
  return {n,d,rho,ops,base,retained,pure,local,digits};
}
function labTimes(c){const b=[0];for(const s of c.stages)b.push(b.at(-1)+s.duration);const t=Array.from({length:c.samples},(_,i)=>b[3]*i/(c.samples-1)).concat(b).sort((a,b)=>a-b);return t.filter((x,i)=>i===0||x-t[i-1]>1e-12);}
// Spectral sums use trigonometric recurrence on the uniform interior grid.
// Boundary intervals are evaluated explicitly, avoiding time-stepping error.
function labCurve(a,o,e,times,n,step){
  const out=labZeros(times.length),tau=-2*Math.PI;
  for(let i=0;i<n;i++)for(let j=i;j<n;j++){
    const k=i*n+j,f=i===j?1:2,x=f*(a.re[k]*o.re[k]+a.im[k]*o.im[k]),y=f*(a.re[k]*o.im[k]-a.im[k]*o.re[k]);
    if(x===0&&y===0)continue;
    const w=tau*(e[i]-e[j]),cd=Math.cos(w*step),sd=Math.sin(w*step);
    let co=Math.cos(w*times[0]),si=Math.sin(w*times[0]);
    for(let t=0;t<times.length;t++){
      out[t]+=x*co+y*si;
      if(t+1<times.length){
        if(Math.abs(times[t+1]-times[t]-step)<1e-12){const next=co*cd-si*sd;si=si*cd+co*sd;co=next;}
        else{co=Math.cos(w*times[t+1]);si=Math.sin(w*times[t+1]);}
      }
    }
  }
  return out;
}
function labSelect(rho,b,n){
  const selected={re:labZeros(n*n),im:labZeros(n*n)};
  for(let a=0;a<4;a++)for(let k=0;k<n*n;k++){selected.re[k]+=b[a]*rho[a].re[k];selected.im[k]+=b[a]*rho[a].im[k];}
  return selected;
}

// Eq. (5) uses the prepared ensemble. Resolve each thermal mode in the
// Fock basis, but keep the phases of all coherent modes and the spin.
// The sparse supports across components contain at most 2d entries.
function labComponents(c,local,digits,d){
  const q=c.nc+1, parts=new Map();
  const up=Math.cos(c.spin.theta/2), down=Math.sin(c.spin.theta/2);
  for(let i=0;i<d;i++){
    let key=0,weight=1,amp=1,phase=0;
    for(let j=0;j<c.N;j++){
      const m=c.modes[j], k=digits[j][i], p=local[j].re[k*(q+1)];
      if(m.type==='coherent'){
        amp*=Math.sqrt(p);
        phase+=k*(m.arg-Math.PI/2); // same local Fock phase as labSetup
      }else{
        key=q*key+k;
        weight*=p;
      }
    }
    if(weight===0 || amp===0)continue;
    if(!parts.has(key))parts.set(key,{weight,ket:[]});
    const ket=parts.get(key).ket;
    if(up)ket.push({index:i,re:amp*up*Math.cos(phase),im:amp*up*Math.sin(phase)});
    if(down)ket.push({index:i+d,re:amp*down*Math.cos(phase+c.spin.phi),im:amp*down*Math.sin(phase+c.spin.phi)});
  }
  return Array.from(parts.values());
}

function labParticipation(components,v,n){
  const re=labZeros(n),im=labZeros(n);
  let average=0;
  for(const part of components){
    re.fill(0); im.fill(0);
    for(const a of part.ket){
      const row=a.index*n;
      for(let j=0;j<n;j++){
        re[j]+=v[row+j]*a.re;
        im[j]+=v[row+j]*a.im;
      }
    }
    let inverse=0;
    for(let j=0;j<n;j++)inverse+=(re[j]**2+im[j]**2)**2;
    average+=part.weight/inverse;
  }
  return average;
}

// Eq. (7), with a fixed comparison grid independent of the switched run.
function labWindow(e,rho,z,drive){
  if(drive===0)return {deltaWindow:null,meanWindow:null};
  const period=1/Math.abs(drive),times=Array.from({length:97},(_,k)=>(1+k/8)*period);
  const values=labCurve(rho,z,e,times,e.length,period/8);
  const mean=values.reduce((sum,x)=>sum+x,0)/values.length;
  return {meanWindow:mean,deltaWindow:Math.sqrt(values.reduce((sum,x)=>sum+(x-mean)**2,0)/(values.length-1))};
}

// Spectra of the same preparation held at one detuning indefinitely.
// Energies and gaps use MHz. Spin z is real symmetric in this basis.
function labSpectrum(e,rho,spinZ,v,components,drive){
  const z=spinZ.re;
  const n=e.length, energy=Array.from(e);
  const weight=energy.map((_,i)=>Math.min(1,Math.max(0,rho.re[i*n+i])));
  const tolerance=1e-10, count=n*(n-1)/2;
  const gap=labZeros(count), index=new Uint32Array(count);
  let length=0;
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
    const f=e[j]-e[i], k=i*n+j;
    if(f<=tolerance || z[k]===0)continue; // exclude DC
    gap[length]=f;
    index[length++]=k;
  }
  const order=Uint32Array.from({length},(_,i)=>i);
  order.sort((a,b)=>gap[a]-gap[b]);

  // Equal gaps contribute to one complex Fourier amplitude. Counting both
  // signs gives 2|A|² for a positive-frequency line in the real signal.
  const lines=labZeros(length), strengths=labZeros(length);
  let m=0,total=0;
  for(let i=0;i<length;){
    const f=gap[order[i]];
    let re=0,im=0;
    while(i<length && gap[order[i]]-f<=tolerance){
      const k=index[order[i++]];
      re+=rho.re[k]*z[k];
      im+=rho.im[k]*z[k];
    }
    const p=2*(re*re+im*im);
    if(p>0){lines[m]=f;strengths[m++]=p;total+=p;}
  }

  // Limit record size. Keep ties and never redistribute the omitted tail.
  const ranked=strengths.slice(0,m).sort();
  let lost=0,cut=0;
  while(cut<m && lost+ranked[cut]<=1e-8*total)lost+=ranked[cut++];
  const frequency=[],power=[];
  for(let i=0;i<m;i++)if(strengths[i]>=ranked[cut]){
    frequency.push(lines[i]);
    power.push(strengths[i]);
  }
  // An arbitrary rotation within a degenerate eigenspace can change both
  // eigenvector participation numbers. Withhold them in that case.
  const degenerate=energy.some((x,i)=>i>0 && x-energy[i-1]<=tolerance);
  const dMix=degenerate?null:1/weight.reduce((sum,p)=>sum+p*p,0);
  const dEff=degenerate?null:labParticipation(components,v,n);
  // Keep coherences within each unresolved energy block in the DC value.
  let meanInfinity=0;
  for(let first=0;first<n;){
    let end=first+1;
    while(end<n && e[end]-e[first]<=tolerance)end++;
    for(let i=first;i<end;i++)for(let j=first;j<end;j++)meanInfinity+=rho.re[i*n+j]*z[i*n+j];
    first=end;
  }
  const E=energy.reduce((sum,x,i)=>sum+x*rho.re[i*n+i],0);
  // Centered second moment avoids subtracting two nearly equal large numbers.
  const variance=energy.reduce((sum,x,i)=>sum+(x-E)**2*rho.re[i*n+i],0);
  let microcanonical=null;
  if(Number.isFinite(variance) && variance>16*Number.EPSILON*Math.max(1,...energy.map(x=>x*x))){
    const logs=energy.map(x=>-4*(x-E)**2/variance), shift=Math.max(...logs);
    const weights=logs.map(x=>Math.exp(x-shift)), norm=weights.reduce((a,b)=>a+b,0);
    const value=weights.reduce((sum,p,i)=>sum+p*z[i*n+i],0)/norm;
    if(Number.isFinite(value))microcanonical=value;
  }
  const {deltaWindow,meanWindow}=labWindow(e,rho,spinZ,drive);
  return {energy,weight,frequency,power,deltaInfinity:Math.sqrt(total),deltaWindow,meanWindow,meanInfinity,microcanonical,dEff,dMix};
}

function labCalculate(c,onProgress,requested,withSpectra=false){
  const {n,d,ops,base,retained,pure,rho:initial,local,digits}=labSetup(c);let rho=initial,start=0,previous=null;
  const components=withSpectra&&labComponents(c,local,digits,d);
  const t=labTimes(c),r={t,stage:[],sx:[],sy:[],sz:[],occupation:Array.from({length:c.N},()=>[]),spinEntropy:[],pure,distance:{x:[],y:[],z:[]},backflow:{x:0,y:0,z:0},retained:{value:retained,level:retained<.95?'red':retained<.99?'amber':'green'},norm:[],stageEnergy:[]};
  const b=[1,Math.sin(c.spin.theta)*Math.cos(c.spin.phi),Math.sin(c.spin.theta)*Math.sin(c.spin.phi),Math.cos(c.spin.theta)];let cursor=0;
  if(withSpectra)r.spectra=[];
  let preparation;
  for(let s=0;s<3;s++){
    const h=base.slice();for(let i=0;i<n;i++)h[i*n+i]+=(i<d?1:-1)*c.stages[s].det/2;
    const {values:e,vectors:v}=eigen(h,n);
    let basis=v;
    if(previous){
      basis=labZeros(n*n);
      for(let k=0;k<n;k++)for(let i=0;i<n;i++){const x=previous[k*n+i];for(let j=0;j<n;j++)basis[i*n+j]+=x*v[k*n+j];}
    }
    rho=rho.map(a=>({re:labTransform(a.re,basis,n),im:labTransform(a.im,basis,n)}));
    const ob=ops.map(a=>({re:labTransform(a.re,v,n),im:labTransform(a.im,v,n)}));
    const energy=rho.map(a=>e.reduce((sum,x,i)=>sum+x*a.re[i*n+i],0)).reduce((sum,x,i)=>sum+x*b[i],0),end=start+c.stages[s].duration;
    const indices=[];while(cursor<t.length&&(s===2||t[cursor]<end-1e-12))indices.push(cursor++);
    if(requested!==undefined&&indices.includes(requested)){
      const re=labZeros(n*n),im=labZeros(n*n);rho.forEach((a,k)=>{const p=labPhase(a,e,t[requested]-start,n);for(let i=0;i<n*n;i++){re[i]+=b[k]*p.re[i];im[i]+=b[k]*p.im[i];}});const vt=labTranspose(v,n);return {re:labTransform(re,vt,n),im:labTransform(im,vt,n),n,d};
    }
    if(requested===undefined){
      const selected=labSelect(rho,b,n);
      if(withSpectra){
        const same=c.stages.findIndex(stage=>stage.det===c.stages[s].det);
        if(same<s)r.spectra.push(r.spectra[same]);
        else{
          // Reuse the stage eigensystem, but reset to ρ(0) for this comparison.
          let state=selected;
          if(s>0){
            if(!preparation)preparation=labSelect(initial,b,n);
            state={re:labTransform(preparation.re,v,n),im:labTransform(preparation.im,v,n)};
          }
          r.spectra.push(labSpectrum(e,state,ob[3],v,components,c.drive));
        }
      }
      const times=indices.map(i=>t[i]-start),step=t.at(-1)/(c.samples-1);
      const actual=ob.map(o=>labCurve(selected,o,e,times,n,step));
      const channels=[1,2,3].map(k=>[1,2,3].map(o=>labCurve(rho[k],ob[o],e,times,n,step)));
      for(let z=0;z<indices.length;z++){
        r.stage.push(s);r.norm.push(actual[0][z]);r.sx.push(actual[1][z]);r.sy.push(actual[2][z]);r.sz.push(actual[3][z]);r.stageEnergy.push(energy);
        for(let j=0;j<c.N;j++)r.occupation[j].push(actual[4+j][z]);
        const p=Math.max(0,Math.min(.5,(1-Math.hypot(actual[1][z],actual[2][z],actual[3][z]))/2));r.spinEntropy.push(p===0?0:-p*Math.log2(p)-(1-p)*Math.log2(1-p));
        ['x','y','z'].forEach((key,k)=>r.distance[key].push(Math.hypot(...channels[k].map(a=>a[z]))));
      }
    }
    rho=rho.map(a=>labPhase(a,e,c.stages[s].duration,n));previous=v;start=end;if(onProgress)onProgress((s+1)/3);
  }
  for(const k of ['x','y','z'])for(let i=1;i<t.length;i++)r.backflow[k]+=Math.max(0,r.distance[k][i]-r.distance[k][i-1]);return r;
}
function run(config,onProgress){
  const c=labConfig(config),r=labCalculate(c,onProgress&&(x=>onProgress(x/2)),undefined,true),lower=c.nc-(c.N===3?1:2);
  const comparable=c.nc>=3&&!c.modes.some(m=>m.type==='fock'&&m.n>lower),low=comparable?labCalculate({...c,nc:lower},onProgress&&(x=>onProgress(.5+x/2))):null;
  r.flags={};const curves=x=>({...Object.fromEntries(['sx','sy','sz','spinEntropy'].map(k=>[k,x[k]])),...Object.fromEntries(['x','y','z'].map(k=>['distance.'+k,x.distance[k]])),...Object.fromEntries(x.occupation.map((a,j)=>['occupation.'+j,a]))}),other=low&&curves(low);
  for(const [key,a] of Object.entries(curves(r))){const diff=low?Math.max(...a.map((x,i)=>Math.abs(x-other[key][i])/(key.startsWith('occupation.')?Math.max(1,Math.abs(x)):1))):null;r.flags[key]=low?{diff,level:diff<.01?'green':diff<.05?'amber':'red'}:{diff:null,level:'red',reason:'not checked'};}
  if(onProgress)onProgress(1);return r;
}
function negativity(config,sampleIndex){
  const c=labConfig(config);if(!Number.isInteger(sampleIndex)||sampleIndex<0||sampleIndex>=labTimes(c).length)throw Error('Invalid sample index');
  const {re,im,n,d}=labCalculate(c,null,sampleIndex),a=labZeros(n*n),b=labZeros(n*n);
  for(let i=0;i<n;i++)for(let j=i;j<n;j++){const row=Math.floor(j/d)*d+i%d,col=Math.floor(i/d)*d+j%d;a[i*n+j]=re[row*n+col];b[i*n+j]=im[row*n+col];}
  return Math.max(0,Math.log2(hermitianValues(a,b,n).reduce((sum,x)=>sum+Math.abs(x),0)));
}
if (typeof module !== 'undefined') module.exports = {run, negativity};
