// This adapter only routes messages; all numerical work belongs to the engine.
let activeConfig = null;
self.onmessage = async function (event) {
  const {type, config, sampleIndex} = event.data;
  try {
    if (type === 'mps') {
      const result = runMPS(config, fraction => self.postMessage({type:'progress', fraction}));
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
