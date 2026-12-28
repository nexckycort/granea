import {mock} from 'bun:test';
import assert from 'node:assert/strict';

const events=[];
let exists=true;
let failure;
class Directory{
 create(){events.push('create');}
}
class File{
 constructor(dir,name){this.name=name;}
 get exists(){events.push('exists '+this.name);return exists;}
 async write(){
  await Promise.resolve();
  events.push('write '+this.name);
  if(failure==='write')throw new Error('write');
 }
 copySync(dest,{overwrite}){
  assert.equal(overwrite,true);
  events.push('copy '+this.name+' '+dest.name);
  if(failure==='copy')throw new Error('copy');
 }
 moveSync(dest,{overwrite}){
  assert.equal(overwrite,true);
  events.push('move '+this.name+' '+dest.name);
 }
}
mock.module('expo-file-system',()=>({Directory,File,Paths:{document:{uri:'file:///docs/'}}}));
mock.module('@react-native-async-storage/async-storage',()=>({default:{}}));
mock.module('expo-image-manipulator',()=>({ImageManipulator:{},SaveFormat:{}}));
mock.module('react-native',()=>({Image:{}}));
mock.module('../../src/lib/images',()=>({images:{}}));
mock.module('../../src/lib/asset-file',()=>({assetFile:()=>assert.fail('unused')}));
mock.module('../../src/raw/raw-files',()=>({removeUnusedNegatives:()=>assert.fail('unused')}));

const {store,blank}=await import('../../src/library/storage.ts');
const write='write next.json',check='exists library.json',copy='copy library.json backup.json',move='move next.json library.json';
function verify(...steps){
 assert.deepEqual(events.splice(0),['create',...steps]);
}
await store(blank);
verify(write,check,copy,move);
await store(blank,false);
verify(write,move);
exists=false;
await store(blank);
verify(write,check,move);
exists=true;
failure='write';
await assert.rejects(store(blank),/write/);
verify(write);
failure='copy';
await assert.rejects(store(blank),/copy/);
verify(write,check,copy);
