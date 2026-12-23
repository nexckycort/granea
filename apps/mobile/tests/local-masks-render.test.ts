import {test} from 'bun:test';

test('several masks match between the preview and a tiled export in every framing',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/local-masks-integration.mjs']);
 if(result.exitCode!==0)throw new Error(result.stderr.toString());
},180_000);
