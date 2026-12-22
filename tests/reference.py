"""Independent physical-basis reference. No JS source imports or translations."""
import sys
from pathlib import Path
import numpy as np
from scipy.linalg import expm
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'numerics'))
from clos_ed import hamiltonian

PAULI = np.array([[[0,1],[1,0]], [[0,-1j],[1j,0]], [[1,0],[0,-1]]], dtype=complex)

def environment(c):
    q=c['nc']+1
    rho=np.ones((1,1),complex)
    for m in c['modes']:
        if m['type']=='thermal':
            p=(m['nbar']/(1+m['nbar']))**np.arange(q)
            local=np.diag(p/p.sum())
        elif m['type']=='fock':
            local=np.zeros((q,q)); local[m['n'],m['n']]=1
        else:
            alpha=m['abs']*np.exp(1j*m['arg'])
            v=np.ones(q,complex)
            for k in range(1,q): v[k]=v[k-1]*alpha/np.sqrt(k)
            v/=np.linalg.norm(v);local=np.outer(v,v.conj())
        rho=np.kron(rho,local)
    return rho

def reference(c,times,spin=None,reset=False):
    q=c['nc']+1; d=q**c['N']; env=environment(c)
    if spin is None:
        s=c.get('spin',{'theta':np.pi,'phi':0})
        v=np.array([np.cos(s['theta']/2),np.sin(s['theta']/2)*np.exp(1j*s['phi'])])
        spin=np.outer(v,v.conj())
    rho=np.kron(spin,env)
    obs=[np.kron(s,np.eye(d)) for s in PAULI]
    for j in range(c['N']):
        diag=[(i//q**(c['N']-j-1))%q for i in range(d)]
        obs.append(np.kron(np.eye(2),np.diag(diag)))
    # eta1=1; weights independently encode each requested eta_j.
    hs=[hamiltonian(c['N'],c['nc'],c['omega'],1,c['drive'],s['det'],weights=np.array(c['eta'])*np.sqrt(np.array(c['omega'])/c['omega'][0])) for s in c['stages']]
    out=[]; densities=[]; energies=[];start=0; stage=0
    for t in times:
        while stage<2 and t>=start+c['stages'][stage]['duration']-1e-12:
            duration=c['stages'][stage]['duration'];u=expm(-2j*np.pi*hs[stage]*duration);rho=u @ rho @ u.conj().T
            if reset:
                reduced=np.trace(rho.reshape(2,d,2,d),axis1=1,axis2=3)
                rho=np.kron(reduced,env)
            start+=duration;stage+=1
        u=expm(-2j*np.pi*hs[stage]*(t-start)); rt=u @ rho @ u.conj().T
        out.append([np.trace(rt @ o).real for o in obs]);densities.append(rt);energies.append(np.trace(rt @ hs[stage]).real)
    return np.array(out),densities,np.array(energies)
