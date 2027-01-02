import {expect,test} from 'bun:test';
import {createUpdateRefresh,restartToUpdate,updateCheckInterval} from '../src/settings/update-refresh';

test('returns to the foreground look for updates at most once per interval, also after a failure',async()=>{
 let time=1_000_000,checks=0,offline=false;
 const refresh=createUpdateRefresh(async()=>{checks++;if(offline)throw new Error('offline');},()=>time);
 await refresh();
 expect(checks).toBe(0);
 time+=updateCheckInterval;
 offline=true;
 await refresh();
 await refresh();
 expect(checks).toBe(1);
 time+=updateCheckInterval;
 offline=false;
 await refresh();
 expect(checks).toBe(2);
 time-=10*updateCheckInterval;
 await refresh();
 expect(checks).toBe(3);
});

test('a slow check is never started twice',async()=>{
 let time=0,checks=0;
 let finish=()=>{};
 const refresh=createUpdateRefresh(()=>{checks++;return new Promise<void>(resolve=>{finish=resolve;});},()=>time);
 time=updateCheckInterval;
 const first=refresh();
 time*=2;
 await refresh();
 expect(checks).toBe(1);
 finish();
 await first;
});

test('a restart waits for the photo being developed and the library',async()=>{
 const run=async(failing?:'save'|'reload')=>{
  const steps:string[]=[];
  const step=(name:string)=>async()=>{await Promise.resolve();steps.push(name);if(name===failing)throw new Error(name);};
  const result=await restartToUpdate({
   hold:async()=>{steps.push('hold');return ()=>{steps.push('resume');};},
   save:step('save'),reload:step('reload'),
  }).then(()=>'done',()=>'failed');
  return [...steps,result];
 };
 expect(await run()).toEqual(['hold','save','reload','done']);
 expect(await run('save')).toEqual(['hold','save','resume','failed']);
 expect(await run('reload')).toEqual(['hold','save','reload','resume','failed']);
});
