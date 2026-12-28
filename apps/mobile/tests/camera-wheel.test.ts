import {expect,test} from 'bun:test';

test('the camera strip, filter search, favorites and quick controls respond to taps',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/camera-wheel-integration.mjs']);
 expect(result.stderr.toString()).toBe('');
 expect(result.exitCode).toBe(0);
});
