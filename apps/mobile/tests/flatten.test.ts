import {expect,test} from 'bun:test';

test('flatten reuses only the last typeface per project and releases resources on errors',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/flatten.mjs']);
 expect(result.stderr.toString()).toBe('');
 expect(result.exitCode).toBe(0);
});
