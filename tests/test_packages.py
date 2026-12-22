import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest
import numpy as np
from reference import reference, PAULI
from clos_ed import evolve
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
from verify_files import verify

def js(c):
    return json.loads(subprocess.check_output(['node',str(ROOT/'tests/bridge.js')],input=json.dumps(c).encode(),cwd=ROOT))

def config(N=1,nc=4,kind='thermal'):
    return dict(N=N,nc=nc,omega=[.724,1.22,1.7][:N],eta=[.54,.29,.14][:N],drive=.73,
        spin=dict(theta=1.1,phi=.7),modes=[dict(type='thermal',nbar=.4) if kind=='thermal' else dict(type='coherent',abs=.6,arg=.4) if kind=='coherent' else dict(type='fock',n=1) for _ in range(N)],
        stages=[dict(det=x,duration=y) for x,y in zip([.5,-.3,.8],[.31,.43,.57])],samples=13)

def curves(r): return np.array([r['sx'],r['sy'],r['sz'],*r['occupation']]).T

class PackageA(unittest.TestCase):
    def test_A3_independent_original_solvers(self):
        for N,nc in [(1,6),(2,6),(3,3)]:
            for det in [0,.5]:
                c=json.loads((ROOT/f'explorer/preset{N}.json').read_text())['config'];c.update(nc=nc,det=det,cycles=3,steps=13,spin=1)
                command=['node',str(ROOT/'explorer/compute.js'),*map(str,range(c['steps']))]
                actual=json.loads(subprocess.check_output(command,input=json.dumps(c).encode()))
                times=np.array([f['t'] for f in actual['frames']]);z=np.array([f['z'] for f in actual['frames']])
                weights=np.array(c['eta'])*np.sqrt(np.array(c['omega'])/c['omega'][0])
                expected,_=evolve(N,nc,c['omega'],1,c['drive'],det,c['nbar'],times,weights)
                np.testing.assert_allclose(z,expected,atol=1e-8,rtol=0)
                if det:
                    wrong,_=evolve(N,nc,c['omega'],1,c['drive'],-det,c['nbar'],times,weights)
                    self.assertGreater(np.max(abs(z-wrong)),1e-3)

class PackageB(unittest.TestCase):
    def test_B2_three_stages_general_states(self):
        for N in [1,2]:
            for kind in ['thermal','fock','coherent']:
                c=config(N,3,kind);r=js(c);ref,_,energy=reference(c,r['t'])
                np.testing.assert_allclose(curves(r),ref,atol=1e-8,rtol=0)
                np.testing.assert_allclose(r['stageEnergy'],energy,atol=1e-9,rtol=0)
    def test_distances_independent_reference(self):
        for kind in ['thermal','coherent']:
            c=config(2,3,kind);r=js(c)
            for k,key in enumerate('xyz'):
                plus=reference(c,r['t'],(np.eye(2)+PAULI[k])/2)[0][:,:3]
                minus=reference(c,r['t'],(np.eye(2)-PAULI[k])/2)[0][:,:3]
                dist=np.linalg.norm(plus-minus,axis=1)/2
                np.testing.assert_allclose(r['distance'][key],dist,atol=1e-8,rtol=0)
                self.assertAlmostEqual(r['backflow'][key],np.maximum(0,np.diff(dist)).sum(),places=8)
    def test_B5_independent_trace_and_stage_energy(self):
        c=config(2,3,'coherent');r=js(c);_,densities,energies=reference(c,r['t'])
        traces=[np.trace(rho).real for rho in densities]
        np.testing.assert_allclose(traces,1,atol=1e-10,rtol=0)
        np.testing.assert_allclose(r['norm'],traces,atol=1e-10,rtol=0)
        np.testing.assert_allclose(r['stageEnergy'],energies,atol=1e-9,rtol=0)
        for stage in range(3):
            values=energies[np.array(r['stage'])==stage]
            self.assertGreaterEqual(len(values),3)
            self.assertLess(np.ptp(values),1e-9)

    def test_B7_reset_modes_fails_B1_and_B2(self):
        for equal in [False,True]:
            c=config(1,5,'coherent')
            if equal:
                for s in c['stages']:s['det']=.5
            r=js(c);good=reference(c,r['t'])[0];bad=reference(c,r['t'],reset=True)[0]
            np.testing.assert_allclose(curves(r),good,atol=1e-8,rtol=0)
            self.assertGreater(np.max(abs(bad-good)),1e-3)
            with self.assertRaises(AssertionError):np.testing.assert_allclose(curves(r),bad,atol=1e-8,rtol=0)
    def test_negativity_independent_partial_transpose(self):
        for kind in ['coherent','thermal']:
            c=config(1,3,kind);r=js(c);index=len(r['t'])-1;rho=reference(c,r['t'])[1][index];d=4
            pt=rho.reshape(2,d,2,d).transpose(2,1,0,3).reshape(2*d,2*d)
            expected=np.log2(np.abs(np.linalg.eigvalsh(pt)).sum())
            actual=float(subprocess.check_output(['node',str(ROOT/'tests/bridge.js'),'negativity',str(index)],input=json.dumps(c).encode()))
            self.assertAlmostEqual(actual,expected,places=9)
