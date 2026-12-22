import type {Picture} from './layout';

export const delays=[2,3,5,10] as const;
export type Delay=typeof delays[number];
export type BoothPlan={index:number;shots:1|4};

type Session={
 shots?:BoothPlan['shots'];
 delay?:Delay;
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
  for(let shot=1;shot<=(session.shots??4);shot++){
   for(let seconds:number=session.delay??3;seconds>0;seconds--){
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
