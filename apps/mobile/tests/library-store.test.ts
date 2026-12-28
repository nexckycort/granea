import {expect,test} from 'bun:test';

test('store prepares one directory per save and finishes each step before replacing the library',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/library-store.mjs']);
 expect(result.stderr.toString()).toBe('');
 expect(result.exitCode).toBe(0);
});
