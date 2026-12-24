import {expect,test} from 'bun:test';

test('the language is chosen inside the app, kept, and carried by backups',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/language-integration.mjs']);
 expect(result.exitCode,result.stderr.toString()).toBe(0);
});
