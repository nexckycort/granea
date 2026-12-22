import type {Picture} from './layout';

type Session={
 active:()=>boolean;
 tick:(shot:number,seconds:number)=>void;
 wait:()=>Promise<void>;
 capture:(track:(uri:string)=>void)=>Promise<Picture>;
 discard:(uri:string)=>void;
 finish:(photos:Picture[])=>void;
};

export async function takeStrip(session:Session){
 const pending=new Set<string>();
 const photos:Picture[]=[];
 try{
  for(let shot=1;shot<=4;shot++){
   for(let seconds=3;seconds>0;seconds--){
    if(!session.active())return;
    session.tick(shot,seconds);
    await session.wait();
   }
   if(!session.active())return;
   session.tick(shot,0);
   photos.push(await session.capture(uri=>pending.add(uri)));
  }
  if(!session.active())return;
  session.finish(photos);
  pending.clear();
 }finally{
  for(const uri of pending)session.discard(uri);
 }
}
