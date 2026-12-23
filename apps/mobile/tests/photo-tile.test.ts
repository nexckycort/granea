import {expect,test} from 'bun:test';

test('a tap opens a photo, and touching and holding starts a selection',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/photo-tile.mjs']);
 expect(result.stderr.toString()).toBe('');
 expect(result.exitCode).toBe(0);
});
