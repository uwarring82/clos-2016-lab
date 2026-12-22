const fs=require('node:fs');
const {run,negativity}=require('../lab/engine.js');
const c=JSON.parse(fs.readFileSync(0,'utf8'));
console.log(JSON.stringify(process.argv[2]==='negativity'?negativity(c,Number(process.argv[3])):run(c)));
