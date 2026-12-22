import {test,expect} from 'bun:test';

test('camera only forwards user controls to a started foreground session',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/camera-integration.mjs']);
 if(result.exitCode!==0)throw new Error(result.stderr.toString());
 expect(result.exitCode).toBe(0);
});
