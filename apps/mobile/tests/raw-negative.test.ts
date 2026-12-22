import {beforeEach,expect,mock,test} from 'bun:test';
import {cache,disk,documents,failure,fakeFileSystem,put} from './fixtures/fake-files.ts';
import {decodeNegative,encodeNegative,latestOnly,negativeKey,sameSettings,sliderToTemperature,temperatureToSlider,unusedNegatives,type RawSettings} from '../src/raw/raw-model.ts';

const calls:{input:string;output:string;options:unknown}[]=[];
let nativeFails=false;
await mock.module('expo-file-system',()=>fakeFileSystem);
await mock.module('expo',()=>({requireOptionalNativeModule:()=>({develop:(input:string,output:string,options:unknown)=>{
 calls.push({input,output,options});
 put(output);
 return nativeFails?Promise.reject(new Error('native')):Promise.resolve({width:4,height:3,temperature:5200,tint:8});
}})}));
const raw=await import('../src/raw/raw-files.ts');

const photo=(id:string)=>({uri:documents+'granea-photos/'+id+'.jpg'});
const stored=()=>[...disk.keys()].filter(uri=>uri.startsWith(documents+'granea-raw/')).map(uri=>uri.slice(documents.length+11)).sort();
const cached=()=>[...disk.keys()].filter(uri=>uri.startsWith(cache));
const settings:RawSettings={exposure:1.5,balance:{temperature:4300,tint:12}};
async function imported(id:string,name='IMG_1.CR3'){
 const jpeg=cache+'granea-raw-'+id+'.jpg',source=cache+'DocumentPicker/'+name;
 put(jpeg);put(source,'sensor data of '+id);
 await raw.stageNegative(jpeg,{uri:source,name});
 expect(await raw.keepNegative(jpeg,photo(id))).toBe(true);
 raw.discardDeveloped(jpeg);
 return photo(id);
}
beforeEach(()=>{disk.clear();calls.length=0;failure.write=false;nativeFails=false;});

test('an imported RAW moves to private storage untouched and is found again by its photo',async()=>{
 const target=await imported('one');
 expect(cached()).toEqual([]);
 expect(stored()).toEqual(['files/granea-raw-one.cr3','photos/one.json']);
 expect(disk.get(documents+'granea-raw/files/granea-raw-one.cr3')?.text).toBe('sensor data of one');
 expect(raw.findNegative(target)).toEqual({file:'granea-raw-one.cr3',name:'IMG_1.CR3',settings:{exposure:0}});
 expect(raw.findNegative(photo('other'))).toBeNull();
});

test('a new development shares the negative and remembers its own settings',async()=>{
 const original=await imported('one');
 const negative=raw.findNegative(original);
 if(!negative)throw new Error('missing');
 const uri=await raw.developCopy(negative,settings);
 expect(calls).toEqual([{input:documents+'granea-raw/files/granea-raw-one.cr3',output:uri,options:{exposure:1.5,temperature:4300,tint:12,maxSide:0}}]);
 await raw.keepNegative(uri,photo('two'));
 raw.discardDeveloped(uri);
 expect(cached()).toEqual([]);
 expect(stored()).toEqual(['files/granea-raw-one.cr3','photos/one.json','photos/two.json']);
 expect(raw.findNegative(photo('two'))?.settings).toEqual(settings);
 expect(raw.findNegative(original)?.settings).toEqual({exposure:0});
});

test('previews ask for a small size and a failed development leaves no files',async()=>{
 const negative=raw.findNegative(await imported('one'));
 if(!negative)throw new Error('missing');
 const {uri}=await raw.developPreview(negative,{exposure:0},1280);
 expect(calls[0]?.options).toEqual({exposure:0,maxSide:1280});
 raw.discardDeveloped(uri);
 nativeFails=true;
 expect(await raw.developCopy(negative,settings).catch((error:unknown)=>error)).toBeInstanceOf(Error);
 expect(cached()).toEqual([]);
 expect(raw.findNegative(photo('one'))).not.toBeNull();
});

test('a record that cannot be written reports the failure and leaves no loose RAW',async()=>{
 const jpeg=cache+'granea-raw-one.jpg';
 put(jpeg);put(cache+'a.dng');
 await raw.stageNegative(jpeg,{uri:cache+'a.dng',name:'a.dng'});
 failure.write=true;
 let error:unknown;
 await raw.keepNegative(jpeg,photo('one')).catch((reason:unknown)=>{error=reason;});
 expect(error).toBeInstanceOf(Error);
 expect(stored()).toEqual([]);
});

test('ordinary imports and files outside the cache are left alone',async()=>{
 for(const uri of [cache+'ImagePicker/photo.jpg',documents+'granea-photos/granea-raw-x.jpg',cache+'granea-raw-x.png']){
  put(uri);
  expect(await raw.keepNegative(uri,photo('one'))).toBe(false);
  raw.discardDeveloped(uri);
  expect(disk.has(uri)).toBe(true);
 }
});

test('cleanup removes a negative only after its last photo is gone',async()=>{
 await imported('one');
 const negative=raw.findNegative(photo('one'));
 if(!negative)throw new Error('missing');
 const copy=await raw.developCopy(negative,settings);
 await raw.keepNegative(copy,photo('two'));
 const age=()=>{for(const entry of disk.values())entry.lastModified=Date.now()-2*60*60*1000;};
 const rest=[photo('a'),photo('b')];
 expect(raw.removeUnusedNegatives({photos:rest,preserved:false})).toBe(0);
 age();
 expect(raw.removeUnusedNegatives({photos:rest,preserved:true})).toBe(0);
 expect(raw.removeUnusedNegatives({photos:[photo('two'),...rest],preserved:false})).toBe(0);
 expect(raw.findNegative(photo('two'))).not.toBeNull();
 expect(raw.removeUnusedNegatives({photos:rest,preserved:false})).toBe(1);
 expect(stored()).toEqual([]);
});

test('cleanup keeps everything when the library or a record looks damaged',()=>{
 const link=(name:string,file:string|null)=>({name:name+'.json',lastModified:0,negative:file?{file,name:'',settings:{exposure:0}}:null});
 const files=[{name:'a.dng',lastModified:0},{name:'b.dng',lastModified:0}],now=1e10;
 const links=[link('a','a.dng'),link('b','b.dng')];
 expect(unusedNegatives([],links,files,now)).toEqual({links:[],files:[]});
 expect(unusedNegatives([photo('x')],links,files,now)).toEqual({links:[],files:[]});
 expect(unusedNegatives([photo('x')],[link('a','a.dng')],files,now)).toEqual({links:['a.json'],files:['a.dng','b.dng']});
 expect(unusedNegatives([photo('b'),photo('x')],[link('a','a.dng'),link('b',null)],files,now)).toEqual({links:['a.json'],files:[]});
 expect(unusedNegatives([photo('x')],[],[{name:'a.dng',lastModified:null}],now).files).toEqual([]);
});

test('stored records are validated',()=>{
 const negative={file:'granea-raw-1.dng',name:'a.dng',settings};
 expect(decodeNegative(encodeNegative(negative))).toEqual(negative);
 const with_=(change:object)=>decodeNegative(JSON.stringify({version:1,...negative,...change}));
 for(const change of [{version:2},{file:'../library.json'},{file:'a/b.dng'},{file:4}])expect(with_(change)).toBeNull();
 expect(decodeNegative('{')).toBeNull();
 expect(with_({settings:{exposure:99,balance:{temperature:1,tint:'x'}}})?.settings).toEqual({exposure:3,balance:{temperature:1500,tint:0}});
 expect(with_({settings:{exposure:'x',balance:{tint:4}}})?.settings).toEqual({exposure:0});
});

test('versions of a photo share its negative and other originals do not',()=>{
 expect(negativeKey(photo('one'))).toBe('one');
 expect(negativeKey({uri:documents+'granea-photos/one-normalized.jpg'})).toBe('one-normalized');
 expect(negativeKey({uri:'https://example.com/'})).toBeUndefined();
});

test('the temperature control covers its range in even steps and settings compare by value',()=>{
 expect([0,100].map(sliderToTemperature)).toEqual([2000,12000]);
 for(const kelvin of [2000,3200,5500,7500,12000])expect(sliderToTemperature(temperatureToSlider(kelvin))).toBe(kelvin);
 expect([temperatureToSlider(1500),temperatureToSlider(50000)]).toEqual([0,100]);
 expect(sameSettings(settings,{exposure:1.5,balance:{temperature:4300,tint:12}})).toBe(true);
 expect(sameSettings(settings,{exposure:1.5})).toBe(false);
});

test('only the newest value waits while a preview is being developed',async()=>{
 const seen:number[]=[];
 const releases:(()=>void)[]=[];
 const jobs=latestOnly<number>(value=>{seen.push(value);return new Promise(resolve=>{releases.push(resolve);});});
 for(const value of [1,2,3])jobs.push(value);
 releases[0]?.();
 await Bun.sleep(0);
 expect(seen).toEqual([1,3]);
 jobs.push(4);
 jobs.stop();
 releases[1]?.();
 await Bun.sleep(0);
 jobs.push(5);
 expect(seen).toEqual([1,3,5]);
});

test('Canon CR2 survives the picker cache, repeated development and a new file name',async()=>{
 const source=await imported('canon','IMG_7022.CR2');
 const negative=raw.findNegative(source);
 if(!negative)throw new Error('missing CR2');
 expect(negative.file).toBe('granea-raw-canon.cr2');
 const jpeg=await raw.developCopy(negative,settings);
 const copy=photo('canon-copy');
 expect(await raw.keepNegative(jpeg,copy)).toBe(true);
 raw.discardDeveloped(jpeg);
 expect(raw.findNegative(copy)).toEqual({...negative,settings});
 expect(disk.get(documents+'granea-raw/files/granea-raw-canon.cr2')?.text).toBe('sensor data of canon');
});
