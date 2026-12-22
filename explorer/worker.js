// Each parameter change gets a new worker. The UI requests only one frame
// at a time, so that a quick scrub never queues every intermediate state.
let run;
self.onmessage = ({data}) => {
  try {
    if(data.config) {
      run = prepare(data.config);
      const {deff,retained,degenerate} = run;
      self.postMessage({trace:run.trace(),deff,retained,degenerate});
    } else {
      self.postMessage({index:data.index,frame:run.frame(data.index)});
    }
  } catch(e) { self.postMessage({error:e.message}); }
};
