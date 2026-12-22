const {run}=require('../lab/engine.js');
for(const N of [1,2,3]){
 const p=require(`../explorer/preset${N}.json`).config;
 const c={N,omega:p.omega,eta:p.eta,drive:p.drive,modes:p.nbar.map(nbar=>({type:'thermal',nbar})),stages:[0,.5,-.5].map(det=>({det,duration:13/(3*p.drive)})),samples:300};
 const start=performance.now(),r=run(c),seconds=(performance.now()-start)/1000;
 console.log(JSON.stringify({N,nc:[0,16,10,6][N],samples:c.samples,returnedSamples:r.t.length,seconds,budgetSeconds:N===3?60:5,withinBudget:seconds<(N===3?60:5)}));
}
