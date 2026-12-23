// Run the solvers in a worker and combine diagnostic runs on their common grids.
let activeConfig = null;
self.onmessage = async function (event) {
  const {type, config, sampleIndex} = event.data;
  try {
    if (type === 'phase') {
      const result = runThermalVectors(config,
        fraction => self.postMessage({type:'progress',fraction}),
        r => {if(r.draws<config.draws) self.postMessage({type:'partial',result:r});});
      self.postMessage({type:'mps-result',result});
    } else if (type === 'mps') {
      const total = 1 + (config.refine ? .5 : 0) + (config.vector ? 1 : 0);
      const progress = (offset,weight) => f => self.postMessage({type:'progress',fraction:(offset+weight*f)/total});
      const result = runMPS(config,progress(0,1));
      // Compare with the dense window only on exact 97-point sampling grids.
      if (config.stages.every(s=>s.det===config.stages[0].det) &&
          Math.abs(result.t.at(-1)*config.drive-13)<1e-10 && result.steps%104===0 &&
          config.stepCounts.every(n=>n===config.stepCounts[0])) {
        const stride = result.steps/104;
        const values = Array.from({length:97}, (_,i)=>result.sz[(8+i)*stride]);
        const mean = values.reduce((a,b)=>a+b)/values.length;
        const sd = Math.sqrt(values.reduce((sum,z)=>sum+(z-mean)**2,0)/(values.length-1));
        result.window = {mean,sd,count:values.length};
      }
      if (config.refine) {
        const half = config.stepCounts.map(n=>n/2);
        const coarse = runMPS({...config,stepCounts:half},progress(1,.5));
        const correction = coarse.sz.map((z,i)=>(result.sz[2*i]-z)/3);
        result.refinement = {t:coarse.t, coarseSz:coarse.sz, stepCounts:half,
          sz:correction.map((d,i)=>result.sz[2*i]+d),
          maxStepEstimate:Math.max(...correction.map(Math.abs))};
      }
      if (config.vector) {
        const full = runVector(config,progress(config.refine ? 1.5 : 1,1));
        result.vector = {sz:full.sz, maxDifference:Math.max(...full.sz.map((z,i)=>Math.abs(z-result.sz[i])))};
      }
      self.postMessage({type:'mps-result', result});
    } else if (type === 'run') {
      activeConfig = config;
      const result = await run(config, fraction => self.postMessage({type:'progress', fraction}));
      self.postMessage({type:'result', result});
    } else if (type === 'negativity') {
      if (!activeConfig) throw new Error('Run first.');
      const value = await negativity(activeConfig, sampleIndex);
      self.postMessage({type:'negativity', value, sampleIndex});
    } else throw new Error('Unknown worker request.');
  } catch (error) {
    self.postMessage({type:'error', message:String(error.message || error)});
  }
};
