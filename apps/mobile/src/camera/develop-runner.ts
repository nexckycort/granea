import type {Photo} from '../editor/model';
import {createQueue} from '../lib/serial';
import {discardable,emptyQueue,knows,queueStep,type DevelopQueue,type QueueEvent,type Shot} from './develop-queue';

export type Attempt={
 /** The photos of this press were already added to the library in this session. */
 placed:boolean;
 /** Call in the same tick that adds the photos to the library. */
 place:(photoIds:string[])=>void;
 /** Whether the app has left the foreground since the attempt started, which can make decoding and drawing fail. */
 interrupted:()=>boolean;
};
/** What is on disk from earlier: presses to develop, those that failed too often, and those already in the library. */
export type Found={waiting:Shot[];exhausted:Shot[];placed:{id:string;photoIds:string[]}[]};
export type Darkroom={
 /** Looks for presses on disk, oldest first, leaving out the ones the queue knows. */
 find:(known:(id:string)=>boolean)=>Promise<Found>;
 /** Turns a press into photos of the library. Resolves to none if its folder or its photos are gone. */
 develop:(shot:Shot,attempt:Attempt)=>Promise<Photo[]>;
 discard:(id:string)=>void;
 /** Tells whether a photo is in the library on screen, and in the one saved on disk if it was saved in this session. */
 shown:()=>(photoId:string)=>boolean;
 saved:()=>((photoId:string)=>boolean)|undefined;
 failed:(error:unknown)=>void;
 /** Nothing is left to do for now. */
 drained:()=>void;
};
export type Developed=(id:string,photos:Photo[])=>void;

/**
 * Develops the presses of the shutter one at a time, in order, whatever screen is open. It works only while the app is
 * in the foreground and nobody holds it. The folders on disk are the queue: this only remembers which ones to visit.
 */
export function createDeveloper(room:Darkroom){
 let queue=emptyQueue;
 let work:Promise<void>|undefined;
 let awake=false,holds=0,naps=0;
 const listeners=new Set<()=>void>();
 const watchers=new Set<Developed>();
 /** A press must not be found on disk while its frames are still being moved there. */
 const onDisk=createQueue();

 function step(event:QueueEvent){
  const next=queueStep(queue,event);
  if(next===queue)return;
  queue=next;
  for(const listener of listeners)listener();
 }
 /** Deletes the folders whose photos are safe. Call when the library changes or is saved. */
 function check(){
  if(!queue.placed.length)return;
  step({type:'shown',has:room.shown()});
  const saved=room.saved();
  if(saved)step({type:'saved',has:saved});
  if(holds)return;
  for(const {id} of discardable(queue)){
   room.discard(id);
   step({type:'discarded',id});
  }
 }
 const ready=()=>awake&&!holds&&queue.waiting.length>0;
 async function drain(){
  while(ready()){
   step({type:'start'});
   const shot=queue.active!;
   const nap=naps;
   const interrupted=()=>naps!==nap;
   try{
    const photos=await room.develop(shot,{
     placed:queue.placed.some(({id})=>id===shot.id),interrupted,
     place:photoIds=>step({type:'placed',id:shot.id,photoIds}),
    });
    step({type:'finished'});
    if(photos.length)for(const watcher of watchers)watcher(shot.id,photos);
   }catch(error){
    if(interrupted())step({type:'interrupted'});
    else{
     step({type:'failed'});
     room.failed(error);
    }
   }
   check();
  }
 }
 function run(){
  if(work||!ready())return;
  work=drain().finally(()=>{
   work=undefined;
   if(ready())run();
   else if(awake&&!queue.waiting.length)room.drained();
  });
 }
 const find=()=>onDisk(async()=>{
  const found=await room.find(id=>knows(queue,id));
  step({type:'added',shots:found.waiting});
  step({type:'exhausted',shots:found.exhausted});
  for(const item of found.placed)if(!knows(queue,item.id))step({type:'placed',...item});
  check();
 }).then(run);

 return {
  subscribe(this:void,listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};},
  /** Changes only when the queue does. */
  queue(this:void):DevelopQueue{return queue;},
  onDeveloped(watcher:Developed){watchers.add(watcher);return ()=>{watchers.delete(watcher);};},
  /** Resolves once the press is safe on disk, long before it is developed. */
  async keep(store:()=>Promise<Shot>){
   try{
    await onDisk(async()=>{step({type:'added',shots:[await store()]});});
    run();
   }catch(error){
    // Some frames of the press may have reached the disk.
    void find().catch(()=>{});
    throw error;
   }
  },
  find,
  retry(){step({type:'retry'});run();},
  wake(){awake=true;run();},
  sleep(){awake=false;naps++;},
  /** Lets the current photo finish and then stops, until the returned function is called. */
  async hold(){
   holds++;
   await work;
   let held=true;
   return ()=>{
    if(!held)return;
    held=false;
    if(--holds)return;
    check();
    // A restored backup may have brought presses of its own.
    void find().catch(()=>{});
   };
  },
  check,
 };
}
export type Developer=ReturnType<typeof createDeveloper>;
