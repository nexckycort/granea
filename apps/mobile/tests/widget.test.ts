import {expect,test} from 'bun:test';
import {freshEdit,type Photo} from '../src/editor/model.ts';
import {translators} from '../src/i18n/copy.ts';
import {widgetCopy} from '../src/i18n/widget-copy.ts';
import {photoFolder} from '../src/library/library-codec.ts';
import {dataFolders} from '../src/backup/manifest.ts';
import {redirectSystemPath} from '../src/app/+native-intent.ts';
import {decodeWidgetLink,decodeWidgetState,newestPhotos,planWidget,widgetFile,widgetLimit,widgetSource,type WidgetState} from '../src/widget/widget-plan.ts';
import {pinWidget} from '../src/widget/pin-widget.ts';
import {createWidgetSync,type WidgetHost} from '../src/widget/widget-sync.ts';

const photo=(id:string,created:number,more:Partial<Photo>={}):Photo=>({id,uri:'file:///docs/'+photoFolder+'/'+id+'.jpg',preview:'file:///docs/'+photoFolder+'/'+id+'-preview.jpg',
 name:id,width:4000,height:3000,created,favorite:false,edit:freshEdit(),history:[],...more});
const roll=(count:number)=>Array.from({length:count},(_,index)=>photo('p'+index,index));
const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));

function phone(widgets=1){
 const log={renders:[] as string[],publishes:[] as string[][],errors:0};
 const phone={widgets,active:true,stored:null as WidgetState|null,files:new Set<string>(),onRender:(_photo:Photo)=>{},log};
 const host:WidgetHost={
  installed:()=>Promise.resolve(phone.widgets>0),
  read:()=>Promise.resolve(phone.stored),
  publish:(state,rendered)=>{
   if(!phone.widgets)return Promise.resolve(false);
   for(const file of rendered.keys())phone.files.add(file);
   const kept=new Set(state.photos.map(({file})=>file));
   for(const file of kept)expect(phone.files.has(file)).toBe(true);
   phone.files=kept;phone.stored=state;
   log.publishes.push(state.photos.map(({id})=>id));
   return Promise.resolve(true);
  },
  clear:()=>{phone.stored=null;phone.files.clear();return Promise.resolve();},
  render:item=>{phone.onRender(item);log.renders.push(item.id);return Promise.resolve('file:///cache/'+item.id);},
  pause:()=>Promise.resolve(),
  active:()=>phone.active,
  report:()=>{log.errors++;},
 };
 const sync=createWidgetSync(host,{quiet:5,busy:80});
 sync.speak('es');
 return {phone,sync,log};
}
const settled=()=>wait(30);

test('the widget takes the 12 newest photos by when they entered Granea and leaves the samples out',()=>{
 const photos=[...roll(20),photo('sample',99,{sample:true}),photo('old-shot',50,{takenAt:0})];
 const newest=newestPhotos(photos).map(({id})=>id);
 expect(newest).toHaveLength(widgetLimit);
 expect(newest.slice(0,3)).toEqual(['old-shot','p19','p18']);
 expect(photos[0].id).toBe('p0');
});

test('a copy is named after what changes how the photo looks',()=>{
 const base=photo('a',1),name=widgetFile(base);
 expect(name).toMatch(/^[0-9a-z]{1,60}\.jpg$/);
 expect(widgetFile({...base,name:'x',favorite:true,albumId:'b',thumb:'t',takenAt:3})).toBe(name);
 // iOS moves the documents folder when the app is updated.
 expect(widgetFile({...base,preview:base.preview.replace('/docs/','/moved/')})).toBe(name);
 const others=[{...base,id:'b'},{...base,preview:base.preview.replace('preview','preview-2')},{...base,edit:{...base.edit,exposure:10}}].map(widgetFile);
 expect(new Set([name,...others]).size).toBe(4);
 // A face matters only once something is drawn on it.
 expect(widgetFile({...base,face:null})).toBe(name);
});

test('renders come from previews, never from originals',()=>{
 const frame={x:0,y:0,zoom:1,rotation:0};
 const composed=photo('a',1,{edit:{...freshEdit(),composition:{kind:'double-exposure',source:{uri:'original-2',preview:'preview-2',width:1,height:1},first:frame,second:frame,blend:'Screen',opacity:50,swapped:false}}});
 const source=widgetSource(composed);
 expect(source.uri).toBe(composed.preview);
 expect(source.edit.composition?.source.uri).toBe('preview-2');
 expect(composed.edit.composition?.source.uri).toBe('original-2');
});

test('an edited photo keeps its old copy until the new one is ready',()=>{
 const before=photo('a',1),after={...before,edit:{...before.edit,exposure:20}};
 const plan=planWidget([after],[{id:'a',file:widgetFile(before)}]);
 expect(plan.missing.map(({file})=>file)).toEqual([widgetFile(after)]);
 expect(plan.entries(new Set())).toEqual([{id:'a',file:widgetFile(before)}]);
 expect(plan.entries(new Set([widgetFile(after)]))).toEqual([{id:'a',file:widgetFile(after)}]);
});

test('nothing is rendered or written until a widget is added',async()=>{
 const {phone:device,sync,log}=phone(0);
 sync.saved(roll(3));
 await settled();
 expect(log).toEqual({renders:[],publishes:[],errors:0});
 expect(device.stored).toBeNull();
 device.widgets=1;
 sync.wake();
 await settled();
 expect(log.publishes).toEqual([['p2','p1','p0']]);
});

test('only photos that changed are rendered again',async()=>{
 const {sync,log}=phone();
 const photos=roll(6);
 sync.saved(photos);
 await settled();
 expect(log.renders).toEqual(['p5','p4','p3','p2','p1','p0']);
 log.renders.length=0;log.publishes.length=0;
 sync.saved(photos.map(item=>({...item,favorite:true})));
 await settled();
 expect(log).toMatchObject({renders:[],publishes:[]});
 sync.saved(photos.map(item=>item.id==='p2'?{...item,edit:{...item.edit,contrast:9}}:item));
 await settled();
 expect(log.renders).toEqual(['p2']);
});

test('a deleted photo leaves the widget at once, even during an edit, and an older one takes its place',async()=>{
 const {phone:device,sync,log}=phone();
 const photos=roll(13);
 sync.saved(photos);
 await settled();
 log.publishes.length=0;
 sync.setBusy(true);
 sync.saved(photos.filter(({id})=>id!=='p12'));
 await wait(1);
 expect(log.publishes).toHaveLength(1);
 expect(log.publishes[0]).toHaveLength(11);
 expect(log.publishes[0]).not.toContain('p12');
 expect(device.files.size).toBe(11);
 sync.setBusy(false);
 await settled();
 expect(device.stored?.photos.map(({id})=>id)).toEqual(Array.from({length:12},(_,index)=>'p'+(11-index)));
});

test('a photo deleted right after the app starts does not wait for the first update',async()=>{
 const {phone:device,sync}=phone();
 const kept=photo('a',1);
 device.stored={language:'es',photos:[{id:'gone',file:'gone.jpg'},{id:'a',file:widgetFile(kept)}]};
 device.files=new Set(['gone.jpg',widgetFile(kept)]);
 sync.setBusy(true);
 sync.saved([kept]);
 await wait(1);
 expect(device.stored.photos.map(({id})=>id)).toEqual(['a']);
});

test('a photo deleted while it is being rendered never reaches the widget',async()=>{
 const {phone:device,sync,log}=phone();
 const photos=roll(3);
 device.onRender=item=>{if(item.id==='p2')sync.saved(photos.filter(({id})=>id!=='p2'));};
 sync.saved(photos);
 await settled();
 expect(log.publishes.flat()).not.toContain('p2');
 expect(device.stored?.photos.map(({id})=>id)).toEqual(['p1','p0']);
 expect(device.files.size).toBe(2);
});

test('a restored library replaces what the widget shows',async()=>{
 const {phone:device,sync}=phone();
 sync.saved(roll(3));
 await settled();
 sync.saved([photo('restored',7)]);
 await settled();
 expect(device.stored?.photos.map(({id})=>id)).toEqual(['restored']);
});

test('removing the last widget deletes its files',async()=>{
 const {phone:device,sync}=phone();
 sync.saved(roll(2));
 await settled();
 device.widgets=0;
 sync.wake();
 await settled();
 expect(device.stored).toBeNull();
 expect(device.files.size).toBe(0);
});

test('work waits for the end of an edit and for the app to be on screen',async()=>{
 const {phone:device,sync,log}=phone();
 sync.setBusy(true);
 sync.saved(roll(1));
 await settled();
 expect(log.renders).toEqual([]);
 device.active=false;
 sync.setBusy(false);
 await settled();
 expect(log.renders).toEqual([]);
 device.active=true;
 sync.wake();
 await settled();
 expect(log.renders).toEqual(['p0']);
});

test('a photo that cannot be rendered is skipped once and does not hold up the others',async()=>{
 const {phone:device,sync,log}=phone();
 device.onRender=item=>{if(item.id==='p1')throw new Error('broken');};
 sync.saved(roll(3));
 await settled();
 sync.wake();
 await settled();
 expect(device.stored?.photos.map(({id})=>id)).toEqual(['p2','p0']);
 expect(log.errors).toBe(1);
});

test('an empty library and a new language reach the widget',async()=>{
 const {phone:device,sync}=phone();
 sync.saved([photo('sample',1,{sample:true})]);
 await settled();
 expect(device.stored).toEqual({language:'es',photos:[]});
 sync.speak('en');
 await settled();
 expect(device.stored?.language).toBe('en');
});

test('a damaged manifest is written again',()=>{
 for(const raw of [null,'','{','[]','{"photos":1}'])expect(decodeWidgetState(raw)).toBeNull();
 expect(decodeWidgetState('{"language":"fr","photos":[{"id":"a","file":"b.jpg"},{"id":1},null]}')).toEqual({language:'en',photos:[{id:'a',file:'b.jpg'}]});
});

test('links from the widget are read without trusting them',()=>{
 expect(decodeWidgetLink('granea://widget/photo/a%2Fb')).toEqual({photo:'a/b'});
 for(const url of ['granea://widget','granea://widget/','granea://widget/photo/','granea://widget/photo/a/b','granea://widget/photo/%E0','granea://widget/photo/'+'a'.repeat(301)])
  expect(decodeWidgetLink(url)).toEqual({photo:null});
 for(const url of [null,'granea://camera','granea://widgets','https://granea.app/widget/photo/a','content://widget/photo/a'])expect(decodeWidgetLink(url)).toBeNull();
 // The router has no screen for them.
 expect(redirectSystemPath({path:'granea://widget/photo/a',initial:true})).toBe('/');
 expect(redirectSystemPath({path:'granea://widget/photo/a',initial:false})).toBeNull();
 expect(redirectSystemPath({path:'granea://camera',initial:false})).toBe('granea://camera');
});

test('the copies of the widget stay out of backups and of the folder that is swept',async()=>{
 const store=await Bun.file('modules/granea-widget/android/src/main/java/cc/evuo/granea/widget/WidgetStore.kt').text();
 const folder=store.match(/FOLDER = "([^"]+)"/)?.[1];
 expect(folder).toBeDefined();
 expect(dataFolders as string[]).not.toContain(folder!);
 expect(store).toContain('File(context.noBackupFilesDir, FOLDER)');
 expect(store).toContain(`MAX_PHOTOS = ${widgetLimit}\n`);
});

test('widget texts exist in both languages',async()=>{
 for(const [key,value] of Object.entries(widgetCopy))expect(translators.en(key)).toBe(value);
 const names=async(folder:string)=>[...(await Bun.file('modules/granea-widget/android/src/main/res/'+folder+'/strings.xml').text()).matchAll(/name="(\w+)"/g)].map(match=>match[1]);
 expect(await names('values-es')).toEqual(await names('values'));
});

function launcher(accepts:boolean,places=false){
 const listeners=new Set<()=>void>();
 const place=()=>{listeners.forEach(listener=>listener());};
 return {listeners,place,
  pin:()=>{if(places)place();return accepts;},
  addListener:(_event:'onChange',listener:()=>void)=>{listeners.add(listener);return {remove:()=>{listeners.delete(listener);}};}};
}

test('adding the widget is confirmed once, when the launcher places it',()=>{
 let added=0;
 const home=launcher(true);
 expect(pinWidget(home,()=>added++)).toBeDefined();
 expect(added).toBe(0);
 home.place();home.place();
 expect(added).toBe(1);
 const quick=launcher(true,true);
 pinWidget(quick,()=>added++);
 expect(added).toBe(2);
 expect(quick.listeners.size).toBe(0);
});

test('a refused or abandoned request to add the widget confirms nothing',()=>{
 let added=0;
 const refusing=launcher(false);
 expect(pinWidget(refusing,()=>added++)).toBeUndefined();
 const left=launcher(true);
 pinWidget(left,()=>added++)?.();
 refusing.place();left.place();
 expect(added).toBe(0);
});
