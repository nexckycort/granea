import {expect,test} from 'bun:test';

test('an import of several photos keeps order, failures, negatives and files, and decodes whole photos alone',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/import-photos-integration.mjs']);
 expect(result.exitCode,result.stderr.toString()).toBe(0);
},30_000);
