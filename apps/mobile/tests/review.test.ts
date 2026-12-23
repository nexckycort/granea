import {expect,test} from 'bun:test';
import {asked,countExport,decodeReview,noExports,shouldAsk,type ReviewState} from '../src/review/review-policy';

const day=24*60*60*1000;
const now=new Date('2026-03-10T10:00:00Z').getTime();
const ready:ReviewState={exports:5,since:now-2*day};

test('the store dialog follows saved exports, versions, and errors through the export screen',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/review-integration.mjs']);
 if(result.exitCode!==0)throw new Error(result.stderr.toString());
 expect(result.exitCode).toBe(0);
},30000);

test('asks after several exports over more than one day',()=>{
 expect(shouldAsk(ready,'1.0.0',now)).toBe(true);
 expect(shouldAsk({...ready,exports:4},'1.0.0',now)).toBe(false);
 expect(shouldAsk({...ready,since:now-day+1},'1.0.0',now)).toBe(false);
 expect(shouldAsk(noExports,'1.0.0',now)).toBe(false);
 expect(shouldAsk(ready,'',now)).toBe(false);
});

test('asks once per version and leaves a long pause between versions',()=>{
 const before=(days:number,version:string)=>({...ready,asked:{time:now-days*day,version}});
 expect(shouldAsk(before(500,'1.0.0'),'1.0.0',now)).toBe(false);
 expect(shouldAsk(before(119,'1.0.0'),'1.1.0',now)).toBe(false);
 expect(shouldAsk(before(120,'1.0.0'),'1.1.0',now)).toBe(true);
 expect(asked('1.0.0',now)).toEqual({exports:0,asked:{time:now,version:'1.0.0'}});
});

test('an error starts the count again and keeps the last request',()=>{
 const failed=countExport({...ready,asked:{time:1,version:'1.0.0'}},false,now);
 expect(failed).toEqual({...ready,exports:0,asked:{time:1,version:'1.0.0'}});
 expect(countExport(noExports,true,now)).toEqual({exports:1,since:now});
 expect(countExport(ready,true,now)).toEqual({...ready,exports:6});
});

test('stored values are validated, and a clock that was ahead cannot skip the pause',()=>{
 const state={...ready,asked:{time:now-day,version:'1.0.0'}};
 expect(decodeReview(JSON.parse(JSON.stringify(state)),now)).toEqual(state);
 for(const value of [undefined,null,[],'x',{exports:'9',since:null,asked:3},{exports:-2,since:-1,asked:{}}])expect(decodeReview(value,now)).toEqual({exports:0});
 expect(decodeReview({exports:1e9,since:now+900*day,asked:{time:now+900*day}},now)).toEqual({exports:1e9,since:now,asked:{time:now,version:''}});
});
