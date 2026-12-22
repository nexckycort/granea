import {test} from 'bun:test';

test('the editor previews a person locally and saves the selection only on commit',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/selected-person.mjs']);
 if(result.exitCode!==0)throw new Error(result.stderr.toString());
});
