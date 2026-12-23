// Uncompressed finite-state check for pure Fock inputs. Same Strang split
// as mps.js, with the oscillator gates in the original complex Fock basis.
if (typeof module !== 'undefined' && typeof eigen === 'undefined') {
  require('node:vm').runInThisContext(require('node:fs').readFileSync(__dirname + '/../explorer/eigen.js', 'utf8'));
}

function runVector(config, onProgress) {
  'use strict';
  const {N, omega, eta, drive, stages, spin, nc = 6, stepsPerPeriod = 96} = config;
  const integer = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
  const vector = x => Array.isArray(x) && x.length === N && x.every(Number.isFinite);
  if (!integer(N,1,5) || !integer(nc,3,6) || !integer(stepsPerPeriod,16,128) ||
      !vector(omega) || omega.some(x => x <= 0) || !vector(eta) ||
      !Number.isFinite(drive) || drive <= 0 || !Array.isArray(stages) || stages.length !== 3 ||
      stages.some(s => !Number.isFinite(s.det) || !Number.isFinite(s.duration) || s.duration <= 0) ||
      stages.reduce((v,s) => v+s.duration,0)*drive > 13.01 ||
      (spin !== undefined && spin !== 1 && spin?.theta !== 0)) {
    throw new RangeError('The uncompressed check requires spin up and cutoff 3–6.');
  }
  const modes=config.modes === undefined ? Array(N).fill({type:'fock',n:0}) : config.modes;
  if (!Array.isArray(modes) || modes.length !== N) throw new RangeError('Supply one Fock state per mode.');
  const levels = Array.from(modes, m => {
    if (m?.type === 'fock' && integer(m.n,0,nc)) return m.n;
    if ((m?.type === 'thermal' && m.nbar === 0) || (m?.type === 'coherent' && m.abs === 0)) return 0;
    throw new RangeError('The uncompressed check requires Fock inputs.');
  });
  const counts = config.stepCounts === undefined
    ? stages.map(s => Math.max(1, Math.ceil(s.duration*drive*stepsPerPeriod - 1e-12)))
    : config.stepCounts;
  if (!Array.isArray(counts) || counts.length !== 3 ||
      !counts.every(k => integer(k,1,1668)) || counts.reduce((x,y) => x+y,0) > 1668) {
    throw new RangeError('Invalid stage step counts.');
  }
  const total = counts.reduce((x,y) => x+y,0);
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
  const energy = zeros(dim), up = complex(dim);
  let down = complex(dim), scratch = complex(dim);
  up.re[levels.reduce((idx,n) => q*idx+n,0)] = 1;
  for (let j=0; j<N; j++) {
    const stride = q**(N-1-j);
    for (let i=0; i<dim; i++) energy[i] += omega[j]*(Math.floor(i/stride)%q);
  }
  const result = {t:[0],sz:[1]};
  let start=0, step=0;
  if (onProgress) onProgress(0);
  stages.forEach(({det,duration},stage) => {
    const steps=counts[stage], dt=duration/steps;
    const h=Math.hypot(det,drive), c=Math.cos(Math.PI*h*dt/2);
    const z=det*Math.sin(Math.PI*h*dt/2)/h, u=drive*Math.sin(Math.PI*h*dt/2)/h;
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
    function spinHalf() {
      for (let i=0; i<dim; i++) {
        const a=up.re[i], b=up.im[i], e=down.re[i], f=down.im[i];
        up.re[i]=c*a+z*b+u*f; up.im[i]=c*b-z*a-u*e;
        down.re[i]=c*e-z*f+u*b; down.im[i]=c*f+z*e-u*a;
      }
    }
    for (let k=1; k<=steps; k++) {
      spinHalf();
      for (let i=0; i<dim; i++) {
        const a=up.re[i], b=up.im[i];
        up.re[i]=a*phase.re[i]-b*phase.im[i]; up.im[i]=a*phase.im[i]+b*phase.re[i];
      }
      // Contract the final, contiguous axis and move it to the front.
      // After N contractions the original Fock index order is restored.
      for (let j=N-1; j>=0; j--) {
        const gate=gates[j], stride=dim/q;
        for (let a=0; a<q; a++) for (let m=0; m<stride; m++) {
          let re=0, im=0;
          for (let b=0; b<q; b++) {
            const i=m*q+b, l=a*q+b;
            re += gate.re[l]*down.re[i]-gate.im[l]*down.im[i];
            im += gate.im[l]*down.re[i]+gate.re[l]*down.im[i];
          }
          scratch.re[a*stride+m]=re; scratch.im[a*stride+m]=im;
        }
        const tmp=down; down=scratch; scratch=tmp;
      }
      spinHalf();
      let pu=0, pd=0;
      for (let i=0; i<dim; i++) {
        pu+=up.re[i]**2+up.im[i]**2; pd+=down.re[i]**2+down.im[i]**2;
      }
      if (!(Math.abs(pu+pd-1)<1e-8)) throw new Error('Uncompressed trace lost normalization.');
      result.t.push(start+duration*(k/steps)); result.sz.push(pu-pd);
      step++;
      if (onProgress && (step%4===0 || step===total)) onProgress(step/total);
    }
    start+=duration;
  });
  return result;
}

if (typeof module !== 'undefined') module.exports = {runVector};
