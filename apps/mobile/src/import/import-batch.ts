/** Heavy work takes every slot, so it never runs beside anything else. Turns are given in the order they are asked for. */
function createLanes(limit:number){
 let free=limit;
 const waiting:{slots:number;start:()=>void}[]=[];
 function admit(){
  for(let first=waiting[0];first&&first.slots<=free;first=waiting[0]){
   waiting.shift();
   free-=first.slots;
   first.start();
  }
 }
 return async(slots:number)=>{
  let held=slots;
  await new Promise<void>(start=>{waiting.push({slots,start});admit();});
  return {
   leave(){free+=held;held=0;admit();},
   /** Gives its slot back before waiting, so two photos that ask at once cannot block each other. */
   async alone(){
    if(held===limit)return;
    await new Promise<void>(start=>{
     waiting.unshift({slots:limit,start:()=>{held=limit;start();}});
     free+=held;
     held=0;
     admit();
    });
   },
  };
 };
}

type Batch<T,R>={
 limit:number;
 signal:AbortSignal;
 /** Whether the item can share the phone with others. */
 light:(item:T)=>Promise<boolean>;
 /** Must handle its own failures. `alone` resolves once nothing else runs, and lasts until the item is done. */
 run:(item:T,index:number,alone:()=>Promise<void>)=>Promise<R>;
};
/**
 * Starts the items in order, a few at a time, and returns their results in the same order. After an abort nothing
 * else starts, and the items already running are waited for.
 */
export async function runBatch<T,R>(items:readonly T[],{limit,signal,light,run}:Batch<T,R>):Promise<R[]>{
 const enter=createLanes(limit),running:Promise<R>[]=[];
 for(const [index,item] of items.entries()){
  if(signal.aborted)break;
  const turn=await enter(await light(item)?1:limit);
  if(signal.aborted){turn.leave();break;}
  running.push(run(item,index,()=>turn.alone()).finally(()=>turn.leave()));
 }
 return Promise.all(running);
}

type Dated={created:number;history:{time:number}[]};
/** Photos that finish out of order still get rising times, because the cover of the roll is its latest photo. */
export function datedInOrder<T extends Dated>(photos:readonly T[]):T[]{
 const times=photos.map(photo=>photo.created).sort((a,b)=>a-b);
 let last=0;
 return photos.map((photo,index)=>{
  const time=last=Math.max(times[index]!,last+1);
  return {...photo,created:time,history:photo.history.map(step=>({...step,time}))};
 });
}
