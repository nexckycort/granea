import {expect,test} from 'bun:test';

test('previews are decoded at their own size and originals keep every pixel',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/preview-decode-integration.mjs']);
 expect(result.exitCode,result.stderr.toString()).toBe(0);
},30_000);
