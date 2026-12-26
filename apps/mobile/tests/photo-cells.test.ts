import {expect,test} from 'bun:test';

test('marking a photo redraws only its frame, and taps and holds still reach the current state',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/photo-cells.mjs']);
 expect(result.stderr.toString()).toBe('');
 expect(result.exitCode).toBe(0);
});
