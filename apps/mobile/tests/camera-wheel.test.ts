import {expect,test} from 'bun:test';

test('touching and holding a camera marks it as a favorite',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/camera-wheel-integration.mjs']);
 expect(result.stderr.toString()).toBe('');
 expect(result.exitCode).toBe(0);
});
