import {test} from 'bun:test';

test('the editor keeps new people local and saves only those retouched on commit',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/selected-person.mjs']);
 if(result.exitCode!==0)throw new Error(result.stderr.toString());
});
