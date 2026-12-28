import {expect,test} from 'bun:test';

test('opening an unchanged library writes nothing, and any other library is still saved',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/library-launch.mjs']);
 expect(result.exitCode,result.stderr.toString()).toBe(0);
},30_000);
