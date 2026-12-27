import {beforeEach,expect,mock,test} from 'bun:test';
import {incomingCopy} from '../src/i18n/incoming-copy.ts';
import {hasTranslation} from '../src/i18n/copy.ts';
import {createIncoming,decodeArrivals,failureMessages,inboxFile,incomingQueue,isFileLink,nextStep,photoFormat,placeOf,receivedName,type Queue,type ReceivedPhoto} from '../src/import/incoming.ts';
import {redirectSystemPath} from '../src/app/+native-intent.ts';
import {cache,disk,documents,fakeFileSystem,put} from './fixtures/fake-files.ts';

await mock.module('expo-file-system',()=>fakeFileSystem);
const {discardReceived,sortArrivals,takeFromInbox}=await import('../src/import/incoming-files.ts');

const bytes=(text:string)=>Uint8Array.from(text.padEnd(16,'\0'),char=>char.charCodeAt(0));
const jpeg='\xff\xd8\xff\xe0',folder=cache+'granea-incoming/';
const photo=(name:string):ReceivedPhoto=>({uri:folder+name,name,received:'photo'});
beforeEach(()=>disk.clear());

test('the content of a file decides its format, whatever its name claims',()=>{
 const photos={[jpeg]:'jpg','\x89PNG\r\n\x1a\n':'png','RIFF\0\0\0\0WEBP':'webp','\0\0\0\x18ftypheic':'heic','\0\0\0\x18ftypmif1':'heic'};
 for(const [header,extension] of Object.entries(photos))expect(photoFormat(bytes(header),'x.pdf')).toEqual({received:'photo',extension});
 expect(photoFormat(bytes('II*\0\x10\0\0\0CR'),'IMG_1.CR2')).toEqual({received:'raw',extension:'cr2'});
 expect(photoFormat(bytes('MM\0*'),'')).toEqual({received:'raw',extension:'dng'});
 // A RAW called .jpg must not keep that extension next to its developed JPEG.
 expect(photoFormat(bytes('II*\0'),'fake.jpg')).toEqual({received:'raw',extension:'dng'});
 expect(photoFormat(bytes('\0\0\0\x18ftypcrx '),'a.cr3')).toEqual({received:'raw',extension:'cr3'});
 for(const header of ['','GIF89a','%PDF-1.7','PK\x03\x04','\0\0\0\x18ftypavif','\0\0\0\x18ftypmp42','<svg'])expect(photoFormat(bytes(header),'photo.jpg')).toBeNull();
 expect(photoFormat(bytes('II*\0'),'scan.tiff')).toBeNull();
});

test('names from other apps become plain file names',()=>{
 expect(receivedName('IMG_1.JPG','jpg')).toBe('IMG_1.jpg');
 expect(receivedName('../../granea-library/library.json','jpg')).toBe('library.jpg');
 expect(receivedName('a\\b\\c.png','png')).toBe('c.png');
 expect(receivedName('foto\u202egpj.exe\n','jpg')).toBe('fotogpj.jpg');
 for(const name of ['','..','  ','.jpg','/'])expect(receivedName(name,'jpg')).toBe('IMG.jpg');
 expect(receivedName('ñ'.repeat(500),'heic')).toBe('ñ'.repeat(80)+'.heic');
});

test('native arrivals are validated before their ids become paths',()=>{
 expect(decodeArrivals(null)).toEqual([]);
 expect(decodeArrivals([null,{files:[{id:'../x',name:'a'},{id:'a/b'},{id:4},{id:'ok-1',name:7}],failures:['large','x'],skipped:-2}])).toEqual([
  {files:[{id:'ok-1',name:''}],failures:['large','unreadable'],skipped:0},
 ]);
});

test('only direct children of the iOS Inbox are accepted',()=>{
 const docs='file:///var/mobile/App/Documents/';
 expect(inboxFile('file:///private/var/mobile/App/Documents/Inbox/Mi%20foto.jpg',docs)).toEqual({uri:docs+'Inbox/Mi%20foto.jpg',name:'Mi foto.jpg'});
 for(const url of [null,'granea://x',docs+'granea-library/library.json',docs+'Inbox/',docs+'Inbox/..',docs+'Inbox/%2E%2E',docs+'Inbox/..%2Flibrary.json',docs+'Inbox/a/b.jpg',docs+'Inbox/%E0%A4%A','https://x/Inbox/a.jpg'])expect(inboxFile(url,docs)).toBeNull();
});

test('links to files never reach the router',()=>{
 expect(isFileLink('granea://settings')).toBe(false);
 expect(redirectSystemPath({path:'content://media/external/images/1',initial:true})).toBe('/');
 expect(redirectSystemPath({path:'file:///Inbox/a.jpg',initial:false})).toBeNull();
 expect(redirectSystemPath({path:'granea://settings',initial:false})).toBe('granea://settings');
});

test('photos wait for the user to leave unsaved work',()=>{
 const at=(pathname:string,modal=false,importing=false)=>placeOf({pathname,modal,importing});
 for(const path of ['/editor','/history','/export','/camera','/collage','/layout-grid','/booth'])expect(at(path)).toBe('busy');
 expect([at('/'),at('/settings'),at('/settings/about'),at('/',true),at('/import'),at('/',false,true),at('/editor',true)]).toEqual(['free','free','free','covered','importing','importing','busy']);
 const queue=(kind:'new'|'asked'|'later'|'now'):Queue=>({kind,photos:[photo('a')]});
 expect(nextStep({kind:'empty'},'free')).toBe('wait');
 expect((['free','busy','covered','importing'] as const).map(place=>nextStep(queue('new'),place))).toEqual(['import','ask','notify','wait']);
 for(const kind of ['later','now'] as const)expect((['free','busy','covered','importing'] as const).map(place=>nextStep(queue(kind),place))).toEqual(['import','wait','wait','wait']);
 for(const place of ['free','busy','covered','importing'] as const)expect(nextStep(queue('asked'),place)).toBe('wait');
});

test('the queue keeps every photo and hands each one over once',()=>{
 const incoming=createIncoming();
 let changes=0;
 const stop=incoming.subscribe(()=>changes++);
 incoming.dispatch({type:'received',photos:[]});
 incoming.dispatch({type:'later'});
 expect(changes).toBe(0);
 incoming.dispatch({type:'received',photos:[photo('a')]});
 incoming.dispatch({type:'asked'});
 // A second delivery while the question is open joins it.
 incoming.dispatch({type:'received',photos:[photo('b')]});
 expect(incoming.current().kind).toBe('asked');
 incoming.dispatch({type:'later'});
 // An answer that arrives late changes nothing.
 incoming.dispatch({type:'now'});
 expect(incoming.current().kind).toBe('later');
 incoming.dispatch({type:'received',photos:[photo('c')]});
 expect(incoming.current().kind).toBe('new');
 expect(incoming.take().map(({name})=>name)).toEqual(['a','b','c']);
 expect(incoming.take()).toEqual([]);
 stop();
 expect(incomingQueue({kind:'now',photos:[photo('a')]},{type:'received',photos:[photo('b')]}).kind).toBe('now');
});

test('unsupported files are deleted and reported while the others keep their real format',async()=>{
 put(folder+'one',jpeg);put(folder+'two','GIF89a');put(folder+'three','II*\0');
 const files=[{id:'one',name:'a.png'},{id:'two',name:'b.jpg'},{id:'three',name:'c.DNG'},{id:'gone',name:'d.jpg'}];
 expect(await sortArrivals([{files,failures:['large'],skipped:2}])).toEqual({
  photos:[{uri:folder+'one.jpg',name:'a.jpg',received:'photo'},{uri:folder+'three.dng',name:'c.dng',received:'raw'}],
  failures:['large','unsupported','unreadable'],skipped:2,
 });
 expect([...disk.keys()].sort()).toEqual([folder+'one.jpg',folder+'three.dng']);
});

test('an iOS link delivered twice is taken once, and cleaning never leaves the folder',async()=>{
 const url=documents+'Inbox/a.jpg',mine=documents+'granea-photos/a.jpg';
 put(url,jpeg);put(mine);
 expect((await takeFromInbox(url))?.files.map(({name})=>name)).toEqual(['a.jpg']);
 expect(await takeFromInbox(url)).toBeNull();
 expect(disk.has(url)).toBe(false);
 discardReceived(mine);
 expect(disk.has(mine)).toBe(true);
});

test('every failure has a translated reason, listed once',()=>{
 const codes=['blocked','unreadable','large','pixels','space','unsupported'] as const;
 for(const message of failureMessages(codes))expect(hasTranslation(message)).toBe(true);
 expect(failureMessages(['large','large'])).toHaveLength(1);
 expect(Object.values(incomingCopy).every(Boolean)).toBe(true);
});

test('received photos reach the import flow, open once and never interrupt an edit unasked',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/incoming-integration.mjs']);
 if(result.exitCode!==0)throw new Error(result.stderr.toString());
},30_000);
