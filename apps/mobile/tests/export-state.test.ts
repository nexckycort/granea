import {expect,test} from 'bun:test';
import {exportState,savedResult} from '../src/export/export-state';

test('late native completion after abort cannot show success or leave progress active',async()=>{
 const job=new AbortController();
 const running=exportState({kind:'idle'},{type:'start'});
 const pending=Promise.resolve(1).then(count=>savedResult(job.signal,false,count));
 job.abort();
 const finished=exportState(running,{type:'finish',result:await pending});
 expect(finished).toEqual({kind:'idle'});
 expect(exportState(finished,{type:'progress',value:1})).toBe(finished);
 const {signal}=new AbortController();
 expect(savedResult(signal,true,1)).toBeNull();
 expect(savedResult(signal,false,1)).toEqual({count:1});
});
