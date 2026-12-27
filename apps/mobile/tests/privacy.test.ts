import {test} from 'bun:test';

for(const [name,scenario] of [
 ['qr-card','changing photos invalidates the card even when the next comparison fails'],
 ['report-choice','an opt-out survives a failed write and warns when no storage is available'],
]){
 test(scenario,()=>{
  const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/'+name+'-integration.mjs']);
  if(result.exitCode!==0)throw new Error(result.stderr.toString());
 });
}
