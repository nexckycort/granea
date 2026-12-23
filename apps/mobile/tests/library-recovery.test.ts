import {expect,test} from 'bun:test';
import {neutralDevelop} from '../src/editor/develop';
import {freshEdit,type Edit,type Photo,type Step} from '../src/editor/model';
import {blank,decodeLibrary,encodeLibrary,libraryVersion,maxHistory,referencedFiles,type Library} from '../src/library/library-codec';
import {createPhotoRepair,withDerivedFiles} from '../src/library/photo-repair';
import {applyMakeupLook,makeupLooks} from '../src/makeup/makeup';
import {lenses,neutralEyes} from '../src/makeup/eye-tools';
import {newPoint} from '../src/selective/points';

const edit=freshEdit();
const photo:Photo={id:'p',uri:'original',preview:'preview',thumb:'thumb',width:400,height:300,name:'p',created:0,favorite:false,edit,history:[]};
const decode=(data:unknown)=>decodeLibrary(JSON.stringify(data),'file:///docs/');
const step=(exposure:number,time=0):Step=>({name:'Luz',edit:{...edit,exposure},time});
const recipe={id:'r',name:'test',description:'',edit};

test('a damaged container is rejected instead of loading as an empty library',()=>{
 for(const photos of [null,undefined,{},'error'])expect(()=>decode({...blank,photos})).toThrow();
 for(const version of [0,1.5,'9'])expect(()=>decode({...blank,version})).toThrow();
 expect(decode(blank).library).toEqual(blank);
});

test('nothing the app saves is reported as damaged',()=>{
 const source={uri:'granea-photos/a',preview:'granea-photos/b',width:100,height:100};
 const framing={x:0,y:0,zoom:1,rotation:0};
 const makeup=applyMakeupLook(undefined,makeupLooks[0]);
 const eyes={...neutralEyes,color:lenses[1].color,lens:40};
 const edits:Edit[]=[edit,
  {...edit,layers:[],masks:undefined,eyes:neutralEyes,makeup:{strength:50}},
  {...edit,layers:[{id:'a',type:'gaussian-blur',amount:20,intensity:100,enabled:true}],points:[newPoint(.5,.5)],luminanceCurve:[0,.2,.5,.8,1]},
  {...edit,develop:neutralDevelop(),stamp:{text:'',position:'Bottom right',light:true},makeup,eyes},
  {...edit,composition:{kind:'double-exposure',source,first:framing,second:framing,blend:'Screen',opacity:65,swapped:false}},
  {...edit,people:[{id:'a',makeup},{id:'b',eyes},{id:'c',eyes:neutralEyes}]},
 ];
 const photos=edits.map((edit,index):Photo=>({...photo,id:'p'+index,edit,history:[{name:'Original',edit:freshEdit(),time:0},{name:'x',edit,time:1}]}));
 const library:Library={...blank,photos,recipes:edits.map((edit,index)=>({...recipe,id:'r'+index,edit}))};
 const first=decodeLibrary(encodeLibrary(library),'file:///docs/');
 expect(first.dropped).toBe(0);
 expect(first.library.photos.map(item=>item.history.length)).toEqual(edits.map(()=>2));
 for(let version=1;version<=libraryVersion;version++)expect(decode({...library,version}).dropped).toBe(0);
});

test('every damaged setting, step and duplicate is counted so the file is preserved',()=>{
 const lost=(value:object)=>decode({...blank,photos:[{...photo,edit:{...edit,...value}}]}).dropped;
 expect(lost({layers:[{id:'a',type:'cube-lut',lut:{data:'@lut:missing'}}]})).toBe(1);
 expect(lost({composition:{kind:'wiggle'}})).toBe(1);
 expect(lost({points:[null]})).toBe(1);
 expect(lost({people:[{id:'a',makeup:'x'}]})).toBe(1);
 expect(lost({eyes:'x',makeup:'x',stamp:{},luminanceCurve:[1]})).toBe(4);
 const {library,dropped}=decode({...blank,photos:[{...photo,history:[null,{edit:null}]}],albums:[recipe,recipe],recipes:[recipe,recipe]});
 expect(dropped).toBe(4);
 expect(library.photos).toHaveLength(1);
 expect(library.albums).toHaveLength(1);
 expect(library.recipes).toHaveLength(1);
});

test('a damaged history gets back its original and current steps',()=>{
 const current={...edit,exposure:45};
 const history=(steps:unknown[])=>decode({...blank,photos:[{...photo,edit:current,history:steps}]}).library.photos[0].history;
 for(const steps of [[],[null],[null,step(3),null],[null,...Array.from({length:maxHistory-2},()=>step(3)),null]]){
  const restored=history(steps);
  expect(restored.length).toBeLessThanOrEqual(maxHistory);
  expect(restored[0].edit).toEqual(edit);
  expect(restored.at(-1)?.edit).toEqual(current);
 }
 // An intact history is never rewritten, even when its first step already has adjustments.
 expect(history([step(3),step(4)]).map(item=>item.edit.exposure)).toEqual([3,4]);
 const damagedEdit=decode({...blank,photos:[{...photo,edit:'x',history:[step(0),step(9)]}]}).library.photos[0];
 expect(damagedEdit.edit.exposure).toBe(9);
});

test('photos used by a saved recipe survive orphan cleanup',()=>{
 const composition={kind:'double-exposure',source:{uri:'granea-photos/a',preview:'granea-photos/b',width:100,height:100}};
 const files=referencedFiles(decode({...blank,recipes:[{...recipe,edit:{...edit,composition}}]}).library);
 expect(files.has('granea-photos/a')).toBe(true);
 expect(files.has('granea-photos/b')).toBe(true);
});

test('a broken thumbnail is rebuilt once and every version of the photo gets the new files',async()=>{
 let photos=[photo,{...photo,id:'version'},{...photo,id:'other',uri:'other',preview:'other-preview',thumb:'other-thumb'}];
 let rebuilt=0;
 const files={preview:'preview-2',thumb:'thumb-2'};
 const repair=createPhotoRepair(()=>photos,async()=>{rebuilt++;return files;},(broken,next)=>{photos=withDerivedFiles(photos,broken,next);});
 await Promise.all([repair.report('thumb'),repair.report('preview'),repair.report('unknown')]);
 expect(rebuilt).toBe(1);
 expect(photos.map(item=>item.thumb)).toEqual(['thumb-2','thumb-2','other-thumb']);
 await repair.report('thumb-2');
 expect(rebuilt).toBe(1);
});

test('repairs run one at a time, survive a failure and stop when the library closes',async()=>{
 const photos=['a','b','c'].map(id=>({...photo,id,uri:id,preview:id+'-preview',thumb:id+'-thumb'}));
 const events:string[]=[];
 const repair=createPhotoRepair(()=>photos,async item=>{
  events.push('start '+item.id);
  await Promise.resolve();
  events.push('end '+item.id);
  if(item.id==='a')throw new Error('damaged original');
  repair.dispose();
  return {preview:'x',thumb:'x'};
 },()=>events.push('applied'));
 await Promise.all(photos.map(item=>repair.report(item.thumb)));
 expect(events).toEqual(['start a','end a','start b','end b']);
});
