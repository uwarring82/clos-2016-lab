// Batch interface for validating exactly the JS that runs inside the worker.
const fs=require('node:fs'), vm=require('node:vm');
for(const name of ['eigen','hermitian','solver'])
  vm.runInThisContext(fs.readFileSync(__dirname+'/'+name+'.js','utf8'),{filename:name+'.js'});
const config=JSON.parse(fs.readFileSync(0,'utf8'));
const model=prepare(config), z=model.trace();
const frames=process.argv.slice(2).map(i=>{
  const sample=model.frame(Number(i));
  if(Math.abs(sample.z-z[i])>1e-8)throw Error('Spectral trace and state disagree');
  return sample;
});
console.log(JSON.stringify({deff:model.deff,retained:model.retained,frames}));
