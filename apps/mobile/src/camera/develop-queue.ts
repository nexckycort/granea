/**
 * Which presses of the shutter still have to become photos. Pure, so every order of events can be tested. A press is
 * its folder on disk, and only its name and number of frames are kept in memory, however long the queue gets.
 */
export type Shot={id:string;frames:number};
/**
 * The photos of a press that are in the library. `new` until the library shows them, and `settled` once its folder is no
 * longer needed: the library was saved with them, or the user has already deleted them.
 */
export type Placed={id:string;photoIds:string[];state:'new'|'shown'|'settled'};
export type DevelopQueue={waiting:readonly Shot[];active?:Shot;failed:readonly Shot[];placed:readonly Placed[]};
type Has=(photoId:string)=>boolean;
export type QueueEvent=
 |{type:'added';shots:readonly Shot[]}
 /** Presses that failed in earlier sessions. */
 |{type:'exhausted';shots:readonly Shot[]}
 |{type:'start'}
 |{type:'placed';id:string;photoIds:string[]}
 |{type:'finished'}
 |{type:'failed'}
 /** The app left the foreground, which is not the fault of the photo. */
 |{type:'interrupted'}
 |{type:'retry'}
 |{type:'shown';has:Has}
 |{type:'saved';has:Has}
 |{type:'discarded';id:string};

export const emptyQueue:DevelopQueue={waiting:[],failed:[],placed:[]};

export const knows=({waiting,active,failed,placed}:DevelopQueue,id:string)=>
 active?.id===id||[waiting,failed,placed].some(list=>list.some(item=>item.id===id));

/** The photos of a press are added together, so one of them is enough to know that all were. */
function look(queue:DevelopQueue,next:(item:Placed,present:boolean)=>Placed['state'],has:Has):DevelopQueue{
 let changed=false;
 const placed=queue.placed.map(item=>{
  const state=next(item,item.photoIds.some(has));
  if(state===item.state)return item;
  changed=true;
  return {...item,state};
 });
 return changed?{...queue,placed}:queue;
}

export function queueStep(queue:DevelopQueue,event:QueueEvent):DevelopQueue{
 const {active,...idle}=queue;
 switch(event.type){
  case 'added':case 'exhausted':{
   const fresh=event.shots.filter(({id})=>!knows(queue,id));
   if(!fresh.length)return queue;
   return event.type==='added'?{...queue,waiting:[...queue.waiting,...fresh]}:{...queue,failed:[...queue.failed,...fresh]};
  }
  case 'start':{
   const [first,...waiting]=queue.waiting;
   return active||!first?queue:{...queue,waiting,active:first};
  }
  case 'placed':return {...queue,placed:[...queue.placed.filter(({id})=>id!==event.id),{id:event.id,photoIds:event.photoIds,state:'new'}]};
  case 'finished':return active?idle:queue;
  case 'failed':return active?{...idle,failed:[...queue.failed,active]}:queue;
  case 'interrupted':return active?{...idle,waiting:[active,...queue.waiting]}:queue;
  case 'retry':return queue.failed.length?{...queue,failed:[],waiting:[...queue.failed,...queue.waiting]}:queue;
  case 'shown':return look(queue,({state},present)=>present?state==='new'?'shown':state:state==='shown'?'settled':state,event.has);
  case 'saved':return look(queue,({state},present)=>present?'settled':state,event.has);
  case 'discarded':return {...queue,placed:queue.placed.filter(({id})=>id!==event.id)};
 }
}

/** Folders that can be deleted. The active one may still be copying its photos to the gallery. */
export const discardable=({placed,active}:DevelopQueue)=>placed.filter(({id,state})=>state==='settled'&&id!==active?.id);

const frames=(shots:readonly Shot[])=>shots.reduce((sum,shot)=>sum+shot.frames,0);
export const developing=({waiting,active}:DevelopQueue)=>frames(waiting)+(active?.frames??0);
export const undeveloped=({failed}:DevelopQueue)=>frames(failed);
