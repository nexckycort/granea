import {expect,test} from 'bun:test';
import {freshEdit,type Photo} from '../src/editor/model';
import {pendingPhotos} from '../src/export/export-state';
import {createQueue} from '../src/lib/serial';
import {faceQueue} from '../src/makeup/face-queue';

const photo:Photo={id:'p',uri:'original',preview:'preview',width:400,height:300,name:'p',created:0,favorite:false,edit:freshEdit(),history:[]};

test('a retry skips the photos already saved to the gallery',()=>{
 const photos=['a','b','c'].map(id=>({...photo,id}));
 expect(pendingPhotos(photos,[photos[0]]).map(item=>item.id)).toEqual(['b','c']);
 expect(pendingPhotos(photos,photos)).toEqual([]);
});

test('renders take turns and a failed one lets the next start',async()=>{
 const queue=createQueue();
 const events:string[]=[];
 const failed=queue(async()=>{events.push('start');await Promise.resolve();events.push('fail');throw new Error('fail');});
 const next=queue(()=>{events.push('next');return Promise.resolve(1);});
 await expect(failed).rejects.toThrow('fail');
 expect(await next).toBe(1);
 expect(events).toEqual(['start','fail','next']);
});

test('export and background detection share one scan and respect a known absence',async()=>{
 const seen:string[]=[],applied:string[]=[];
 const scan=faceQueue(uri=>{seen.push(uri);return Promise.resolve(null);},id=>applied.push(id));
 await Promise.all([scan(photo),scan(photo),scan({...photo,id:'b',face:null})]);
 expect(seen).toEqual([photo.preview]);
 expect(applied).toEqual([photo.id]);
});

test('a failed scan can be tried again',async()=>{
 let attempts=0;
 const scan=faceQueue(()=>++attempts===1?Promise.reject(new Error('busy')):Promise.resolve(null),()=>{});
 await expect(scan(photo)).rejects.toThrow('busy');
 expect(await scan(photo)).toBeNull();
});
