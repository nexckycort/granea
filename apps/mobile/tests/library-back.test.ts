import {test} from 'bun:test';

test('Android Back unwinds focused library views before yielding at Carrete',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/library-back.mjs']);
 if(result.exitCode!==0)throw new Error(result.stderr.toString());
});
