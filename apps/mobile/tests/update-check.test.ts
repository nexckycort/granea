import {expect,test} from 'bun:test';
import {checkForUpdates} from '../src/settings/update-check';

test('manual OTA check downloads only a compatible update or rollback',async()=>{
 for(const action of ['current','update','rollback']){
  const calls:string[]=[];
  const isRollBackToEmbedded=action==='rollback';
  const status=await checkForUpdates({
   async checkForUpdateAsync(){calls.push('check');return {isAvailable:action==='update',isRollBackToEmbedded};},
   async fetchUpdateAsync(){calls.push('fetch');return {isNew:action==='update',isRollBackToEmbedded};},
  },()=>calls.push('downloading'));
  expect(status).toBe(action==='current'?'current':'pending');
  expect(calls).toEqual(action==='current'?['check']:['check','downloading','fetch']);
 }
});

test('network failures never report a current or downloaded OTA',async()=>{
 for(const failCheck of [true,false]){
  await expect(checkForUpdates({
   async checkForUpdateAsync(){
    if(failCheck)throw new Error('offline');
    return {isAvailable:true,isRollBackToEmbedded:false};
   },
   async fetchUpdateAsync(){throw new Error('offline');},
  },()=>{})).rejects.toThrow('offline');
 }
});
