"""Recompute the pinned comparison or test one case. See README.md."""
import argparse
import ctypes as ct
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile
import numpy as np
from scipy.linalg import expm

HERE = Path(__file__).resolve().parent
DATA = HERE / 'traces.json'
CASES = [(5, 10, 0, 128), (5, 10, 1, 96), (4, 10, 0, 384), (4, 10, 1, 384),
         (4, 6, 0, 384), (4, 6, 1, 384)]
SEED = 20261223


def sample(p, nc, detuned, R, folder):
    N, q = p['N'], nc+1
    D = q**N
    lib = Path(folder)/f'gate-{N}-{nc}-{detuned}.so'
    subprocess.run(['g++','-std=c++17','-O3','-march=native','-ffast-math','-fPIC','-shared',
                    f'-DLEVELS={q}',f'-DIONS={N}',f'-DDETUNED={detuned}',
                    str(HERE/'reference.cpp'),'-o',str(lib)],check=True)
    propagate = ct.CDLL(str(lib)).propagate
    propagate.argtypes = [ct.c_void_p]*5 + [ct.c_int]
    propagate.restype = None
    n = np.arange(q)
    dt = 1/(48*p['drive'])
    a = np.diag(np.sqrt(n[1:]), 1)
    ds = [expm(1j*eta*(a+a.T)) for eta in p['eta']]
    gates = np.ascontiguousarray([d@np.diag(np.exp(-2j*np.pi*dt*w*n))@d.conj().T
                                  for d,w in zip(ds,p['omega'])])
    ix = np.indices([q]*N).reshape(N,-1)
    phases = np.exp(-2j*np.pi*dt*(p['omega']@ix))
    nb = np.asarray(p['nbar'])[:,None]
    prob = np.prod((nb/(nb+1))**ix/(nb+1),axis=0)
    prob /= prob.sum()

    def evolve(psi):
        up = np.stack([psi.real,psi.imag],axis=1).copy(order='C')
        down = np.empty_like(up)
        z = np.empty((624,8))
        propagate(phases.ctypes.data,gates.ctypes.data,up.ctypes.data,
                  down.ctypes.data,z.ctypes.data,624)
        if np.max(abs((up**2+down**2).sum((0,1))-1)) >= 1e-9:
            raise ArithmeticError('Normalization failure')
        return np.vstack([np.ones((1,8)),z]).T

    if nc == 6:
        exact = np.empty((D,625))
        for k in range(0,D,8):
            x = np.zeros((D,8),complex)
            x[(k+np.arange(8))%D,np.arange(8)] = 1
            exact[k:k+8] = evolve(x)[:min(8,D-k)]
        return prob@exact
    rng = np.random.Generator(np.random.PCG64(SEED))
    return np.concatenate([evolve(np.sqrt(prob[:,None])*np.exp(2j*np.pi*rng.random((D,8))))
                           for _ in range(R//8)])


def package(p, nc, detuned, traces, pair):
    z = traces if nc==6 else traces.mean(axis=0)
    se = None if nc==6 else traces.std(axis=0,ddof=1)/np.sqrt(len(traces))
    sd_se = None
    if nc!=6:
        loo = (len(traces)*z-traces)/(len(traces)-1)
        sd_se = np.std(loo[:,48::6].std(axis=1,ddof=1))*np.sqrt(len(traces)-1)
    def rounded(a):
        return np.round(a,10).tolist()
    record = dict(N=p['N'],nc=nc,det=p['drive'] if detuned else 0,drive=p['drive'],
                  omega=p['omega'],eta=p['eta'],masses=p['masses'],nbar=p['nbar'],
                  stepsPerPeriod=48,periods=13,spinSite=0,
                  method='enumeration' if nc==6 else 'random-phase',
                  draws=0 if nc==6 else len(traces),seed=None if nc==6 else SEED,
                  sz=rounded(z),se=None if se is None else rounded(se),
                  sdSE=None if sd_se is None else round(float(sd_se),10))
    raw = json.dumps(record,sort_keys=True,separators=(',',':')).encode()
    return dict(reference=record,referenceHash=hashlib.sha256(raw).hexdigest(),
                bond12=rounded(pair[0]),bond16=rounded(pair[1]))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--case',type=int,choices=range(6))
    parser.add_argument('--write',action='store_true')
    args=parser.parse_args()
    if args.write and args.case is not None:
        parser.error('A partial run cannot replace the pinned suite.')
    baseline = None if args.write else json.loads(DATA.read_text())
    presets=json.loads((HERE/'../../page/axial.json').read_text())
    output=[]
    with tempfile.TemporaryDirectory() as tmp:
        for i,(N,nc,detuned,R) in enumerate(CASES):
            if args.case is not None and i!=args.case:
                continue
            p=presets[N-1]
            print('Case',i,'N',N,'cutoff',nc,'detuned',bool(detuned),flush=True)
            traces=sample(p,nc,detuned,R,tmp)
            pair=json.loads(subprocess.check_output(['node',str(HERE/'mps.js'),str(N),str(nc),str(detuned)]))
            item=package(p,nc,detuned,traces,pair)
            output.append(item)
            if baseline is not None:
                for key in ['bond12','bond16']:
                    np.testing.assert_allclose(item[key],baseline[i][key],atol=2e-8,rtol=0)
                for k,v in item['reference'].items():
                    if v is not None and not isinstance(v,str):
                        np.testing.assert_allclose(v,baseline[i]['reference'][k],atol=2e-9,rtol=0)
                    elif v!=baseline[i]['reference'][k]:
                        raise ValueError(k)
            print('verified' if baseline is not None else 'computed',i,flush=True)
    if args.write:
        DATA.write_text(json.dumps(output,separators=(',',':'))+'\n')


if __name__=='__main__':
    main()
