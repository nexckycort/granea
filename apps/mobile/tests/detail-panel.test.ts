import {test} from 'bun:test';

test('the detail panel offers dehaze and noise next to clarity and sharpness',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/detail-panel.mjs']);
 if(result.exitCode!==0)throw new Error(result.stderr.toString());
});
