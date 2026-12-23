// Compute a matched pair of MPS traces for a single verification case.
const {runMPS}=require('../../lab/mps.js');
const [N,nc,detuned]=process.argv.slice(2).map(Number);
const p=require('../../page/axial.json')[N-1];
const det=detuned?p.drive:0;
const stages=Array.from({length:3},()=>({det,duration:13/(3*p.drive)}));
const modes=p.nbar.map(nbar=>({type:'thermal',nbar}));
const traces=[12,16].map(bond=>runMPS({...p,nc,bond,stages,modes,stepsPerPeriod:48}).sz);
process.stdout.write(JSON.stringify(traces));
