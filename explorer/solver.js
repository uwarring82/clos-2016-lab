// Finite-dimensional unitary dynamics. Units are MHz and microseconds.
// The local Fock phase |n> -> i^n |n> makes the displacement real. This
// alters neither partial-trace entropies nor the products H_xy rho_yx.
const TAU = 2 * Math.PI;
const zeros = n => new Float64Array(n);
function displacement(q, eta) {
  const size = q + 30, x = zeros(size*size), d = zeros(q*q);
  if (!eta) {
    for (let i=0; i<q; i++) d[i*q+i] = 1;
    return d;
  }
  for (let i=1; i<size; i++) x[(i-1)*size+i] = Math.sqrt(i);
  const {values:w, vectors:v} = eigen(x, size);
  for (let i=0; i<q; i++) for (let j=0; j<q; j++) {
    for (let k=0; k<size; k++) {
      d[i*q+j] += v[i*size+k]*v[j*size+k]*Math.cos(eta*w[k]+(j-i)*Math.PI/2);
    }
  }
  return d;
}
function entropy(vals) {
  let s=0, trace=0;
  for (const p of vals) {
    if (p < -1e-8 || !Number.isFinite(p)) throw Error('Invalid density spectrum');
    trace+=p;
    if (p>0) s -= p*Math.log2(p);
  }
  if(Math.abs(trace-1)>1e-8) throw Error('Unnormalized density spectrum');
  return Math.max(0,s);
}

// Form only the requested reduced matrices. The upper triangle
// suffices for the Hermitian spectrum.
function reducedDensity(re, im, dims, keep) {
  const n = dims.reduce((a,b)=>a*b);
  const m = keep.reduce((a,b)=>a*dims[b],1), rest=n/m;
  const order = new Int32Array(n);
  for (let i=0; i<n; i++) {
    let a=0, b=0, stride=n;
    for (let j=0; j<dims.length; j++) {
      stride /= dims[j];
      const digit = Math.floor(i/stride)%dims[j];
      if (keep.includes(j)) a = a*dims[j]+digit;
      else b = b*dims[j]+digit;
    }
    order[a*rest+b] = i;
  }
  const real=zeros(m*m), imag=zeros(m*m);
  for (let a=0; a<m; a++) for (let b=a; b<m; b++) {
    let x=0, y=0;
    for (let k=0; k<rest; k++) {
      const ij = order[a*rest+k]*n + order[b*rest+k];
      x += re[ij]; y += im[ij];
    }
    real[a*m+b]=x;
    imag[a*m+b]=y;
  }
  return {real,imag,m};
}

// For |a,k><b,l| the partial transpose on the first subsystem swaps
// a and b. Read the conjugate when an entry lies below the diagonal.
// The original density operator is the thermal mixture, not a pure path.
function logNegativity(real,imag,m,d) {
  const re=zeros(m*m), im=zeros(m*m);
  for(let i=0;i<m;i++) for(let j=i;j<m;j++) {
    const row=j-j%d+i%d, col=i-i%d+j%d;
    const source=row<=col ? row*m+col : col*m+row;
    re[i*m+j]=real[source];
    im[i*m+j]=row<=col ? imag[source] : -imag[source];
  }
  let neg=0, trace=0;
  for(const x of hermitianValues(re,im,m)){
    if(!Number.isFinite(x)) throw Error('Invalid partial-transpose spectrum');
    trace+=x;
    if(x<0) neg-=x;
  }
  if(Math.abs(trace-1)>1e-8) throw Error('Invalid partial-transpose trace');
  const value=Math.log1p(2*neg)/Math.LN2;
  return value<1e-12 ? 0 : value;
}

// Each column of wr+i wi carries sqrt(p) times a pure state. This
// decomposition bounds the convex roof from above. Its component spin
// entropies follow from 2x2 spectra. Combine coherent information with
// the qubit x d trace-norm lower bound of Chen et al., quant-ph/0511155.
function formationBounds(wr,wi,d,spinS,envS,fullS,lnAll) {
  const paths=wr.length/(2*d);
  let average=0, mass=0;
  for(let k=0;k<paths;k++) {
    let up=0,down=0,x=0,y=0;
    for(let i=k;i<d*paths;i+=paths) {
      const j=i+d*paths;
      up+=wr[i]*wr[i]+wi[i]*wi[i];
      down+=wr[j]*wr[j]+wi[j]*wi[j];
      x+=wr[i]*wr[j]+wi[i]*wi[j];
      y+=wi[i]*wr[j]-wr[i]*wi[j];
    }
    const p=up+down;
    if(!p) continue;
    const smaller=Math.max(0,(1-Math.hypot(up-down,2*x,2*y)/p)/2);
    mass+=p;
    average+=p*entropy([smaller,1-smaller]);
  }
  if(!Number.isFinite(average)||Math.abs(mass-1)>1e-8)
    throw Error('Invalid ensemble weights');
  const x=Math.min(1,Math.max(0,Math.expm1(lnAll*Math.LN2)));
  const t=x*x/(2*(1+Math.sqrt(1-x*x)));
  const lower=Math.max(entropy([t,1-t]),spinS-fullS,envS-fullS);
  const upper=Math.min(1,spinS,envS,average);
  if(lower>upper+1e-8) throw Error('Inconsistent formation bounds');
  const hi=upper<1e-12?0:upper;
  return [fullS===0?hi:Math.min(hi,lower<1e-12?0:lower),hi];
}

function correlations(rr,ri,dims,fullS,wr,wi) {
  const N=dims.length-1, d=dims.slice(1).reduce((a,b)=>a*b);
  const modes=Array.from({length:N},(_,i)=>i+1);
  const cache=new Map();
  function marginal(ids) {
    const key=ids.join(',');
    if(!cache.has(key)) {
      const full=ids.length===N+1;
      const {real,imag,m}=full ? {real:rr,imag:ri,m:2*d} : reducedDensity(rr,ri,dims,ids);
      // hermitianValues consumes its input. Evaluate negativity first.
      const ln=ids.length===2 ? logNegativity(real,imag,m,dims[ids[1]]) : null;
      const s=full ? fullS : entropy(hermitianValues(real,imag,m));
      cache.set(key,{s,ln});
    }
    return cache.get(key);
  }
  const mi=[],ln=[];
  for(let i=0;i<=N;i++) for(let j=i+1;j<=N;j++) {
    const pair=marginal([i,j]);
    mi.push(Math.max(0,marginal([i]).s+marginal([j]).s-pair.s));
    ln.push(pair.ln);
  }
  const spinS=marginal([0]).s, envS=marginal(modes).s;
  const total=Math.max(0,spinS+envS-fullS);
  const lnAll=N===1 ? ln[0] : logNegativity(rr,ri,2*d,d);
  const ef=formationBounds(wr,wi,d,spinS,envS,fullS,lnAll);
  return {mi,total,ln,lnAll,ef};
}

function prepare(c) {
  const {N,nc,omega,eta,nbar,spin,det,drive,cycles,steps} = c;
  const q=nc+1, d=q**N, n=2*d, offset=spin===1 ? 0 : d;
  if (![1,2,3].includes(N) || !Number.isInteger(nc) || nc<1 || n>882 ||
      ![1,-1].includes(spin) || !(drive>0 && cycles>0) ||
      !Number.isInteger(steps) || steps<2 || steps>2001 ||
      [omega,eta,nbar].some(a=>a.length!==N) || ![...omega,...eta,...nbar,
      det,drive,cycles].every(Number.isFinite) || omega.some(x=>x<=0) ||
      nbar.some(x=>x<0)) throw Error('Invalid model or basis size');
  const dims=[2,...omega.map(()=>q)];
  const p=zeros(d), h=zeros(n*n), flip=zeros(d*d), groups=new Uint8Array(d*d);
  const dist=nbar.map(m=>m/(1+m)), ds=eta.map(x=>displacement(q,x));
  const digits=omega.map((_,j)=>Int32Array.from({length:d},
    (v,k)=>Math.floor(k/q**(N-1-j))%q));
  let retained=0;
  for (let i=0; i<d; i++) {
    let energy=0, prob=1;
    for (let j=0; j<N; j++) {
      const a=digits[j][i];
      energy += omega[j]*a;
      prob *= (1-dist[j])*dist[j]**a;
    }
    p[i]=prob; retained+=prob;
    h[i*n+i]=energy+det/2;
    h[(i+d)*n+i+d]=energy-det/2;
    for (let k=0; k<d; k++) {
      let f=drive/2, mask=0;
      for (let j=0; j<N; j++) {
        const a=digits[j][i], b=digits[j][k];
        if (a!==b) mask |= 1<<j;
        f *= ds[j][a*q+b];
      }
      h[i*n+d+k]=flip[i*d+k]=f;
      groups[i*d+k]=mask;
    }
  }
  for (let i=0; i<d; i++) p[i]/=retained;
  const {values:e,vectors:v}=eigen(h,n);
  const dt=cycles/((steps-1)*drive), fullS=entropy(p);
  let deff=0, degenerate=false;
  for (let i=0; i<d; i++) {
    let ipr=0;
    for (let k=0; k<n; k++) ipr+=v[(i+offset)*n+k]**4;
    deff+=p[i]/ipr;
  }
  for (let k=1; k<n; k++) if (e[k]-e[k-1]<1e-10) degenerate=true;

  // A spectral sum gives the full trace before any expensive pair diagnostics.
  // Compute one coefficient per energy gap, then step cosines by recurrence.
  function trace() {
    const z=zeros(steps);
    z.fill(-1);
    const vt=zeros(n*d);
    for(let i=0; i<n; i++) for(let k=0; k<d; k++) vt[i*d+k]=v[k*n+i];
    const initial=offset ? zeros(n*d) : vt;
    if(offset) for(let i=0; i<n; i++) for(let k=0; k<d; k++) initial[i*d+k]=v[(k+offset)*n+i];
    for(let i=0; i<n; i++) for(let j=i; j<n; j++) {
      let pop=0, projector=0;
      for(let k=0; k<d; k++) {
        pop+=initial[i*d+k]*initial[j*d+k]*p[k];
        projector+=vt[i*d+k]*vt[j*d+k];
      }
      const a=(i===j?2:4)*pop*projector;
      const cos=Math.cos(TAU*dt*(e[i]-e[j]));
      let prev=a, cur=a*cos;
      z[0]+=prev;
      for(let k=1; k<steps; k++) {
        z[k]+=cur;
        const next=2*cos*cur-prev;
        prev=cur; cur=next;
      }
    }
    return z;
  }

  // Propagate the full thermal ensemble, including its initially weak tails.
  function frame(index) {
    if (!Number.isInteger(index)||index<0||index>=steps) throw Error('Invalid index');
    const t=dt*index;
    const wr=zeros(n*d), wi=zeros(n*d), rr=zeros(n*n), ri=zeros(n*n);
    const co=zeros(n), si=zeros(n);
    for (let k=0; k<n; k++) {
      const phase=-TAU*t*(e[k]-e[0]);
      co[k]=Math.cos(phase); si[k]=Math.sin(phase);
    }
    const a=zeros(n), b=zeros(n);
    for (let i=0; i<n; i++) {
      for (let k=0; k<n; k++) {
        a[k]=v[i*n+k]*co[k]; b[k]=v[i*n+k]*si[k];
      }
      for (let j=0; j<d; j++) {
        if(!p[j])continue;
        const r=(j+offset)*n;
        let x=0,y=0;
        for(let k=0; k<n; k++) {
          const u=v[r+k]; x+=a[k]*u; y+=b[k]*u;
        }
        wr[i*d+j]=x*Math.sqrt(p[j]); wi[i*d+j]=y*Math.sqrt(p[j]);
      }
    }
    const curr=Array(1<<N).fill(0);
    let z=-1;
    for(let i=0; i<n; i++) for(let j=i; j<n; j++) {
      let x=0,y=0;
      const r=i*d, s=j*d;
      for(let k=0; k<d; k++) {
        const u=wr[r+k], w=wi[r+k], f=wr[s+k], g=wi[s+k];
        x+=u*f+w*g; y+=w*f-u*g;
      }
      rr[i*n+j]=rr[j*n+i]=x;
      ri[i*n+j]=y; ri[j*n+i]=-y;
      if (i===j && i<d) z+=2*x;
      if (i<d && j>=d) {
        const ij=r+j-d;
        curr[groups[ij]]-=2*TAU*flip[ij]*y;
      }
    }
    return {t,z,curr,...correlations(rr,ri,dims,fullS,wr,wi)};
  }
  return {deff,retained,degenerate,trace,frame};
}
