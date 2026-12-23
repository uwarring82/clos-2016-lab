// Uncompressed state vectors, using the same Strang split as mps.js.
// Pure Fock inputs and thermal random-phase draws share the same propagator.
// See PHASES.md for the sampling estimators and their limitations.
if (typeof module !== 'undefined' && typeof eigen === 'undefined') {
  require('node:vm').runInThisContext(require('node:fs').readFileSync(__dirname + '/../explorer/eigen.js', 'utf8'));
}

function vectorPlan(config, thermal) {
  'use strict';
  const {N, omega, eta, drive, stages, spin, nc = 6, stepsPerPeriod = 96} = config;
  const integer = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
  const vector = x => Array.isArray(x) && x.length === N && Array.from(x).every(Number.isFinite);
  if (!integer(N,1,5) || !integer(nc,3,thermal ? 10 : 6) || !integer(stepsPerPeriod,16,128) ||
      !vector(omega) || omega.some(x => x <= 0) || !vector(eta) ||
      !Number.isFinite(drive) || drive <= 0 || !Array.isArray(stages) || stages.length !== 3 ||
      Array.from(stages).some(s => !Number.isFinite(s?.det) || !Number.isFinite(s.duration) || s.duration <= 0) ||
      stages.reduce((v,s) => v+s.duration,0)*drive > 13.01 ||
      (spin !== undefined && spin !== 1 && spin?.theta !== 0)) {
    throw new RangeError('Check the vector limits and use spin up with cutoff 3–'+(thermal ? 10 : 6)+'.');
  }
  const modes=config.modes === undefined && !thermal ? Array(N).fill({type:'fock',n:0}) : config.modes;
  if (!Array.isArray(modes) || modes.length !== N) throw new RangeError('Supply one state per mode.');
  if (thermal && !Array.from(modes).every(m => m?.type==='thermal' && Number.isFinite(m.nbar) && m.nbar>=0)) {
    throw new RangeError('Random phases require nonnegative thermal means for every mode.');
  }
  const levels = thermal ? null : Array.from(modes, m => {
    if (m?.type === 'fock' && integer(m.n,0,nc)) return m.n;
    if ((m?.type === 'thermal' && m.nbar === 0) || (m?.type === 'coherent' && m.abs === 0)) return 0;
    throw new RangeError('The uncompressed check requires Fock inputs.');
  });
  const counts = config.stepCounts === undefined
    ? stages.map(s => Math.max(1, Math.ceil(s.duration*drive*stepsPerPeriod - 1e-12)))
    : config.stepCounts;
  if (!Array.isArray(counts) || counts.length !== 3 ||
      !Array.from(counts).every(k => integer(k,1,1668)) || counts.reduce((x,y) => x+y,0) > 1668) {
    throw new RangeError('Invalid stage step counts.');
  }
  const steps = counts.reduce((x,y) => x+y,0);
  const q = nc+1, dim = q**N;
  const zeros = n => new Float64Array(n);
  const complex = n => ({re:zeros(n), im:zeros(n)});
  const x = zeros(q*q);
  for (let n=1; n<q; n++) x[(n-1)*q+n]=Math.sqrt(n);
  const {values:w, vectors:v} = eigen(x,q);
  const displacement = eta.map(h => {
    const d = complex(q*q);
    for (let a=0; a<q; a++) for (let b=0; b<q; b++) for (let k=0; k<q; k++) {
      const c = v[a*q+k]*v[b*q+k];
      d.re[a*q+b] += c*Math.cos(h*w[k]);
      d.im[a*q+b] += c*Math.sin(h*w[k]);
    }
    return d;
  });
  const energy=zeros(dim), amplitude=thermal ? zeros(dim).fill(1) : null;
  let retained=1;
  for (let j=0; j<N; j++) {
    const stride=q**(N-1-j);
    let local;
    if (thermal) {
      const mean=modes[j].nbar, ratio=mean/(1+mean);
      local=Array.from({length:q},(_,k)=>ratio**k);
      const norm=local.reduce((a,b)=>a+b,0);
      retained*=Math.min(1,norm/(1+mean));
      local=local.map(p=>Math.sqrt(p/norm));
    }
    for (let i=0; i<dim; i++) {
      const k=Math.floor(i/stride)%q;
      energy[i]+=omega[j]*k;
      if (thermal) amplitude[i]*=local[k];
    }
  }
  if (!(retained>0)) throw new RangeError('Initial thermal weight underflow.');
  // The gates and sample grid only depend on the protocol. Precompute them
  // once and reuse the propagation buffers between independent phase draws.
  const t=[0],stage=[0],cache=new Map();
  let start=0;
  function motion(dt) {
    if (cache.has(dt)) return cache.get(dt);
    const phase=complex(dim);
    for (let i=0; i<dim; i++) {
      phase.re[i]=Math.cos(2*Math.PI*dt*energy[i]);
      phase.im[i]=-Math.sin(2*Math.PI*dt*energy[i]);
    }
    // Down-spin gate D_j exp(−2πi ν_j n_j dt) D_j† on each mode.
    const gates = displacement.map((d,j) => {
      const gate=complex(q*q);
      for (let a=0; a<q; a++) for (let b=0; b<q; b++) for (let k=0; k<q; k++) {
        const i=a*q+k, l=b*q+k, angle=2*Math.PI*dt*omega[j]*k;
        const re=d.re[i]*d.re[l]+d.im[i]*d.im[l];
        const im=d.im[i]*d.re[l]-d.re[i]*d.im[l];
        gate.re[a*q+b] += re*Math.cos(angle)+im*Math.sin(angle);
        gate.im[a*q+b] += im*Math.cos(angle)-re*Math.sin(angle);
      }
      return gate;
    });
    const data={phase,gates};
    cache.set(dt,data);
    return data;
  }
  const schedule=stages.map(({det,duration},j)=>{
    const count=counts[j], dt=duration/count, h=Math.hypot(det,drive);
    const c=Math.cos(Math.PI*h*dt/2), f=Math.sin(Math.PI*h*dt/2)/h;
    for (let k=1; k<=count; k++) {
      t.push(start+duration*(k/count));
      stage.push(k===count && j<2 ? j+1 : j);
    }
    start+=duration;
    return {count,c,z:det*f,u:drive*f,...motion(dt)};
  });
  const up=complex(dim);
  let down=complex(dim), scratch=complex(dim);
  function spinHalf(c,z,u) {
    for (let i=0; i<dim; i++) {
      const a=up.re[i], b=up.im[i], e=down.re[i], f=down.im[i];
      up.re[i]=c*a+z*b+u*f; up.im[i]=c*b-z*a-u*e;
      down.re[i]=c*e-z*f+u*b; down.im[i]=c*f+z*e-u*a;
    }
  }
  function draw(random, onStep) {
    down.re.fill(0); down.im.fill(0);
    if (thermal) {
      // One independent phase per *joint* occupation tuple.
      for (let i=0; i<dim; i++) {
        const angle=2*Math.PI*random();
        up.re[i]=amplitude[i]*Math.cos(angle);
        up.im[i]=amplitude[i]*Math.sin(angle);
      }
    } else {
      up.re.fill(0); up.im.fill(0);
      up.re[levels.reduce((idx,n)=>q*idx+n,0)]=1;
    }
    const sz=[1];
    let step=0;
    for (const {count,c,z,u,phase,gates} of schedule) {
      for (let k=0; k<count; k++) {
        spinHalf(c,z,u);
        for (let i=0; i<dim; i++) {
          const a=up.re[i], b=up.im[i];
          up.re[i]=a*phase.re[i]-b*phase.im[i]; up.im[i]=a*phase.im[i]+b*phase.re[i];
        }
        // Contract the final, contiguous axis and move it to the front.
        // After N contractions the original Fock index order is restored.
        for (let j=N-1; j>=0; j--) {
          vectorContract(gates[j],down,scratch,q,dim/q);
          const tmp=down; down=scratch; scratch=tmp;
        }
        spinHalf(c,z,u);
        let pu=0, pd=0;
        for (let i=0; i<dim; i++) {
          pu+=up.re[i]**2+up.im[i]**2; pd+=down.re[i]**2+down.im[i]**2;
        }
        if (!(Math.abs(pu+pd-1)<1e-8)) throw new Error('Uncompressed trace lost normalization.');
        sz.push(pu-pd);
        step++;
        if (onStep && (step%4===0 || step===steps)) onStep(step);
      }
    }
    return sz;
  }
  // Restrict figures of merit to a constant drive and the exact 97-point grid.
  const stride=steps%104===0 && Math.abs(start*drive-13)<1e-10 &&
    stages.every((s,j) => s.det===stages[0].det && s.duration===stages[0].duration && counts[j]===counts[0])
    ? steps/104 : 0;
  return {draw,t,stage,steps,retained,stride};
}

function vectorContract(gate, source, target, q, stride) {
  const x=source.re,y=source.im,A=gate.re,B=gate.im;
  // Evaluate two rows per pass to share input loads. Handle an odd final row below.
  let a=0;
  for (; a+1<q; a+=2) for (let m=0; m<stride; m++) {
    let u0=0,v0=0, u1=0,v1=0;
    for (let b=0; b<q; b++) {
      const i=m*q+b,r=x[i],s=y[i],l=a*q+b;
      u0+=A[l]*r-B[l]*s; v0+=A[l]*s+B[l]*r;
      u1+=A[l+q]*r-B[l+q]*s; v1+=A[l+q]*s+B[l+q]*r;
    }
    target.re[a*stride+m]=u0; target.im[a*stride+m]=v0;
    target.re[(a+1)*stride+m]=u1; target.im[(a+1)*stride+m]=v1;
  }
  for (; a<q; a++) for (let m=0; m<stride; m++) {
    let re=0, im=0;
    for (let b=0; b<q; b++) {
      const i=m*q+b, l=a*q+b;
      re += A[l]*x[i]-B[l]*y[i];
      im += A[l]*y[i]+B[l]*x[i];
    }
    target.re[a*stride+m]=re; target.im[a*stride+m]=im;
  }
}

function runVector(config, onProgress) {
  const {draw,t,steps}=vectorPlan(config,false);
  if (onProgress) onProgress(0);
  return {t,sz:draw(null,onProgress && (k=>onProgress(k/steps)))};
}

// xoshiro128** with four initial words from a Weyl sequence and the
// MurmurHash3 finalizer. Use one continuous stream across all draws.
function vectorUniform(seed) {
  function nextWord() {
    seed=(seed+0x9e3779b9)>>>0;
    let x=Math.imul(seed^(seed>>>16),0x85ebca6b);
    x=Math.imul(x^(x>>>13),0xc2b2ae35);
    return x^(x>>>16);
  }
  let a=nextWord(), b=nextWord(), c=nextWord(), d=nextWord();
  return () => {
    const v=Math.imul(b,5), out=Math.imul((v<<7)|(v>>>25),9)>>>0;
    const t=b<<9;
    c^=a; d^=b; b^=c; a^=d; c^=t; d=(d<<11)|(d>>>21);
    return out/4294967296;
  };
}

function phaseWindow(rows) {
  // Jackknife over WHOLE trajectories, preserving temporal covariance.
  const n=rows.length, count=97;
  const average=x=>x.reduce((s,v)=>s+v,0)/x.length;
  const variance=(x,m)=>x.reduce((s,v)=>s+(v-m)**2,0)/(count-1);
  const sum=Array(count).fill(0);
  const diagonal=rows.map(row=>{
    for (let i=0; i<count; i++) sum[i]+=row[i];
    return variance(row,average(row));
  });
  const diag=diagonal.reduce((s,v)=>s+v,0);
  const summary=omit=>{
    const k=omit<0 ? n : n-1;
    const trace=sum.map((s,i)=>(s-(omit<0 ? 0 : rows[omit][i]))/k);
    const mean=average(trace), v=variance(trace,mean);
    const correctedVariance=k>1 ? (k*v-(diag-(omit<0 ? 0 : diagonal[omit]))/k)/(k-1) : null;
    return {mean,sd:Math.sqrt(v),correctedVariance};
  };
  const leaveOut=rows.map((_,i)=>summary(i));
  function jackknife(key) {
    const values=leaveOut.map(x=>x[key]), m=average(values);
    return Math.sqrt((n-1)/n*values.reduce((s,v)=>s+(v-m)**2,0));
  }
  return {...summary(-1),count,sdSE:jackknife('sd'),varianceSE:n>2 ? jackknife('correctedVariance') : null};
}

function runThermalVectors(config, onProgress, onDraw) {
  'use strict';
  const {draws,seed}=config;
  if (!Number.isInteger(draws) || draws<2 || draws>128 ||
      !Number.isInteger(seed) || seed<0 || seed>0xffffffff) {
    throw new RangeError('Use 2–128 phase draws and a seed from 0 to 4294967295.');
  }
  const {draw,t,stage,steps,retained,stride}=vectorPlan(config,true);
  const random=vectorUniform(seed), rows=[];
  const mean=new Float64Array(steps+1), m2=new Float64Array(steps+1);
  let result;
  if (onProgress) onProgress(0);
  for (let n=1; n<=draws; n++) {
    const trace=draw(random,onProgress && (k=>onProgress(((n-1)*steps+k)/(steps*draws))));
    for (let i=0; i<=steps; i++) {
      const delta=trace[i]-mean[i];
      mean[i]+=delta/n;
      m2[i]+=delta*(trace[i]-mean[i]);
    }
    if (stride) rows.push(Array.from({length:97},(_,i)=>trace[(8+i)*stride]));
    if (n===draws || (n>=2 && onDraw)) {
      result={t:t.slice(),sz:Array.from(mean),stage:stage.slice(),steps,retained,
        se:Array.from(m2,v=>Math.sqrt(Math.max(0,v)/(n*(n-1)))),draws:n,seed,
        window:stride ? phaseWindow(rows) : null};
      if (onDraw) onDraw(result);
    }
  }
  return result;
}

if (typeof module !== 'undefined') module.exports = {runVector,runThermalVectors};
