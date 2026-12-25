import {expect,test} from 'bun:test';
import {developing,discardable,emptyQueue,queueStep,undeveloped,type DevelopQueue,type QueueEvent,type Shot} from '../src/camera/develop-queue';
import {createDeveloper,type Darkroom} from '../src/camera/develop-runner';
import type {Photo} from '../src/editor/model';

const shot=(id:string,frames=1):Shot=>({id,frames});
const play=(events:QueueEvent[],from:DevelopQueue=emptyQueue)=>events.reduce(queueStep,from);
const ids=(shots:readonly {id:string}[])=>shots.map(({id})=>id);
const has=(...present:string[])=>(id:string)=>present.includes(id);

test('presses develop one at a time in the order they were taken',()=>{
 let queue=play([{type:'added',shots:[shot('a')]},{type:'added',shots:[shot('b',3),shot('a'),shot('c')]},{type:'start'}]);
 expect(queue.active?.id).toBe('a');
 expect(developing(queue)).toBe(5);
 expect(queueStep(queue,{type:'start'})).toBe(queue);
 queue=play([{type:'finished'},{type:'start'}],queue);
 expect([queue.active?.id,ids(queue.waiting)]).toEqual(['b',['c']]);
 // A folder found on disk again is not a new press, wherever the queue has it.
 expect(play([{type:'added',shots:[shot('b'),shot('c')]}],queue)).toBe(queue);
});

test('a failure steps aside, an interruption keeps its turn, and trying again goes first',()=>{
 let queue=play([{type:'added',shots:[shot('a',2),shot('b'),shot('c')]},{type:'start'},{type:'failed'},{type:'start'}]);
 expect([undeveloped(queue),queue.active?.id]).toEqual([2,'b']);
 queue=play([{type:'interrupted'}],queue);
 expect([queue.active,ids(queue.waiting)]).toEqual([undefined,['b','c']]);
 queue=play([{type:'retry'}],queue);
 expect([ids(queue.waiting),undeveloped(queue)]).toEqual([['a','b','c'],0]);
 expect(queueStep(queue,{type:'retry'})).toBe(queue);
});

test('a folder goes only when its photos are saved or were deleted by the user',()=>{
 const start=play([{type:'added',shots:[shot('a')]},{type:'start'},{type:'placed',id:'a',photoIds:['1','2']}]);
 // An older library that is still being written does not have them, and neither does the screen yet.
 let queue=play([{type:'saved',has:has()},{type:'shown',has:has()}],start);
 expect(discardable(play([{type:'finished'}],queue))).toEqual([]);
 queue=play([{type:'shown',has:has('1','2')},{type:'saved',has:has()}],queue);
 expect(discardable(play([{type:'finished'}],queue))).toEqual([]);
 const saved=play([{type:'saved',has:has('1')}],queue);
 // Its copies may still be on their way to the gallery.
 expect(discardable(saved)).toEqual([]);
 expect(ids(discardable(play([{type:'finished'}],saved)))).toEqual(['a']);
 const deleted=play([{type:'shown',has:has('2')},{type:'finished'}],queue);
 expect(discardable(deleted)).toEqual([]);
 expect(ids(discardable(play([{type:'shown',has:has()}],deleted)))).toEqual(['a']);
});

/** Folders on disk and a library that survive closing the app. */
function phone(){
 const disk=new Map<string,{photoIds:string[]}>();
 const library:string[]=[];
 const log={order:[] as string[],failures:0,drained:0,now:0,most:0};
 const control:{fail?:(id:string)=>boolean;gate?:Promise<void>;saved:boolean;crash?:string}={saved:true};
 let made=0;
 const room=():Darkroom=>({
  find:known=>Promise.resolve({
   waiting:[...disk].filter(([id,{photoIds}])=>!known(id)&&!photoIds.some(photo=>library.includes(photo))).map(([id])=>shot(id)),exhausted:[],
   placed:[...disk].filter(([id,{photoIds}])=>!known(id)&&photoIds.some(photo=>library.includes(photo))).map(([id,{photoIds}])=>({id,photoIds})),
  }),
  async develop({id},{place}){
   log.most=Math.max(log.most,++log.now);
   try{
    await control.gate;
    if(control.fail?.(id))throw new Error('cannot decode');
    if(control.crash===id)return await new Promise<Photo[]>(()=>{});
    const photo='photo-'+made++;
    disk.get(id)!.photoIds=[photo];
    library.push(photo);
    log.order.push(id);
    place([photo]);
    return [{id:photo} as Photo];
   }finally{log.now--;}
  },
  discard:id=>{disk.delete(id);},
  shown:()=>id=>library.includes(id),
  saved:()=>control.saved?id=>library.includes(id):undefined,
  failed:()=>{log.failures++;},drained:()=>{log.drained++;},
 });
 const press=(id:string)=>()=>{disk.set(id,{photoIds:[]});return Promise.resolve(shot(id));};
 return {disk,library,log,control,press,launch:()=>createDeveloper(room())};
}
const settle=()=>new Promise(resolve=>setTimeout(resolve,5));

test('rapid presses are stored at once and develop serially without keeping anything behind',async()=>{
 const {disk,library,log,control,press,launch}=phone();
 let open=()=>{};
 control.gate=new Promise(resolve=>{open=resolve;});
 const developer=launch();
 developer.wake();
 const names=Array.from({length:40},(_,index)=>'s'+index);
 await Promise.all(names.map(name=>developer.keep(press(name))));
 // Every press is safe before the first one is developed.
 expect([disk.size,library.length,developing(developer.queue())]).toEqual([40,0,40]);
 open();
 await settle();
 expect(log.order).toEqual(names);
 expect([log.most,library.length,disk.size,log.drained]).toEqual([1,40,0,1]);
 expect(developer.queue()).toEqual(emptyQueue);
});

test('closing the app halfway neither loses nor repeats a photo',async()=>{
 const {disk,library,log,control,press,launch}=phone();
 control.saved=false;
 control.crash='b';
 const first=launch();
 first.wake();
 for(const name of ['a','b','c'])await first.keep(press(name));
 await settle();
 expect([log.order,disk.size]).toEqual([['a'],3]);
 control.crash=undefined;
 control.saved=true;
 const second=launch();
 second.wake();
 await second.find();
 await settle();
 expect([log.order,library.length,disk.size]).toEqual([['a','b','c'],3,0]);
});

test('one bad photo is kept for later and the rest go on',async()=>{
 const {disk,log,control,press,launch}=phone();
 control.fail=id=>id==='b';
 const developer=launch();
 developer.wake();
 for(const name of ['a','b','c'])await developer.keep(press(name));
 await settle();
 expect([log.order,log.failures,[...disk.keys()],undeveloped(developer.queue())]).toEqual([['a','c'],1,['b'],1]);
 control.fail=undefined;
 developer.retry();
 await settle();
 expect([log.order,disk.size,undeveloped(developer.queue())]).toEqual([['a','c','b'],0,0]);
});

test('leaving the app pauses the queue, and a failure caused by it is not a failure',async()=>{
 const {log,control,press,launch}=phone();
 let open=()=>{};
 control.gate=new Promise(resolve=>{open=resolve;});
 control.fail=()=>true;
 const developer=launch();
 developer.wake();
 await developer.keep(press('a'));
 await developer.keep(press('b'));
 developer.sleep();
 open();
 await settle();
 expect([log.failures,developing(developer.queue())]).toEqual([0,2]);
 control.fail=undefined;
 developer.wake();
 await settle();
 expect(log.order).toEqual(['a','b']);
});

test('a holder waits for the current photo, and presses that arrive with a restored backup are found',async()=>{
 const {disk,log,control,press,launch}=phone();
 let open=()=>{};
 control.gate=new Promise(resolve=>{open=resolve;});
 const developer=launch();
 developer.wake();
 await developer.keep(press('a'));
 await developer.keep(press('b'));
 let held=false;
 const holding=developer.hold().then(release=>{held=true;return release;});
 await settle();
 expect(held).toBe(false);
 open();
 const release=await holding;
 // Nothing on disk changes while the files are being copied.
 expect([log.order,disk.size]).toEqual([['a'],2]);
 disk.set('restored',{photoIds:[]});
 release();
 release();
 await settle();
 expect([log.order,disk.size]).toEqual([['a','b','restored'],0]);
});

test('a press that could not be stored completely is looked for on disk',async()=>{
 const {disk,log,launch}=phone();
 const developer=launch();
 developer.wake();
 await expect(developer.keep(()=>{disk.set('half',{photoIds:[]});return Promise.reject(new Error('disk full'));})).rejects.toThrow('disk full');
 await settle();
 expect(log.order).toEqual(['half']);
});
