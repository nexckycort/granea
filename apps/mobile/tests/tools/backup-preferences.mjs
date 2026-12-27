import {mock} from 'bun:test';
import assert from 'node:assert/strict';

const camera='granea.analog-camera.1',language='granea.language',album='granea.galleryAlbum',favorites='granea.favoritePresets';
const stored=new Map(),calls=[];
let failing=false;
mock.module('@react-native-async-storage/async-storage',()=>({default:{
 multiGet:async keys=>{
  calls.push(keys);
  if(failing)throw new Error('disk');
  return keys.map(key=>[key,stored.get(key)??null]);
 },
}}));
mock.module('expo-file-system',()=>({File:class{},Directory:class{create(){} list(){return [];}},Paths:{document:{uri:'file:///docs/'}}}));
mock.module('expo-image-manipulator',()=>({ImageManipulator:{},SaveFormat:{}}));
mock.module('../../src/lib/images',()=>({images:{}}));
mock.module('../../src/lib/asset-file',()=>({assetFile:()=>assert.fail('unused')}));
mock.module('../../src/raw/raw-files',()=>({removeUnusedNegatives:()=>assert.fail('unused')}));
mock.module('react-native',()=>({Image:{}}));

const {readPreferences}=await import('../../src/library/storage.ts');
const {defaultCameraPreferences}=await import('../../src/camera/analog-camera.ts');
async function backup(){
 calls.length=0;
 const result=JSON.parse(await readPreferences());
 assert.deepEqual(calls,[[camera,language,album,favorites]]);
 return result;
}

assert.deepEqual(await backup(),{version:1,presetFavorites:[]});
stored.set(camera,'{"profile":"square"}');
stored.set(language,'en');
stored.set(album,'false');
stored.set(favorites,'["one",42,"two"]');
const saved=await backup();
assert.equal(saved.camera.profile,'square');
assert.equal(saved.language,'en');
assert.equal(saved.galleryAlbum,false);
assert.deepEqual(saved.presetFavorites,['one','two']);

stored.set(camera,'{');
stored.set(language,'unknown');
stored.set(favorites,'{}');
assert.deepEqual(await backup(),{version:1,camera:defaultCameraPreferences,language:'system',galleryAlbum:false,presetFavorites:[]});
stored.set(favorites,'{');
await assert.rejects(readPreferences(),SyntaxError);
failing=true;
await assert.rejects(readPreferences(),/disk/);
