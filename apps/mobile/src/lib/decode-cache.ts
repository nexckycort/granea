export type DecodeSource<Data,Image>={
 /** Reads the encoded file. Null when it cannot be opened. */
 read:(uri:string)=>Promise<Data|null>;
 decode:(data:Data)=>Image|null;
 free:(data:Data)=>void;
 failed:(uri:string)=>void;
 /** Files read at the same time. */
 limit:number;
};
type Listener<Image>=(image:Image|null)=>void;
type Entry<Image>={state:{kind:'queued'|'reading'}|{kind:'ready';image:Image};listeners:Set<Listener<Image>>};

/**
 * Keeps one decoded image per file while any view shows it. Pure, so tests drive it with doubles.
 * A file is read once however many views ask for it, and one nobody waits for is never decoded.
 */
export function createDecodeCache<Data,Image>(source:DecodeSource<Data,Image>){
 const entries=new Map<string,Entry<Image>>();
 const queue:string[]=[];
 let reading=0;

 function finish(uri:string,entry:Entry<Image>,data:Data|null){
  reading--;
  try{
   let image:Image|null=null;
   if(data!==null){
    // The views that asked are gone. The file opened, so it is not reported as broken.
    if(entry.listeners.size===0){
     entries.delete(uri);
     source.free(data);
     return;
    }
    try{image=source.decode(data);}
    catch{image=null;}
    finally{source.free(data);}
   }
   if(image)entry.state={kind:'ready',image};
   else entries.delete(uri);
   // A listener may leave or ask for another file while it is told.
   const snapshot=[...entry.listeners];
   for(const listener of snapshot)if(entry.listeners.has(listener))listener(image);
   if(!image)source.failed(uri);
  }finally{pump();}
 }

 function pump(){
  while(reading<source.limit){
   // Newest first: while scrolling, the views on screen are the last that asked.
   const uri=queue.pop();
   if(uri===undefined)return;
   const entry=entries.get(uri);
   if(entry?.state.kind!=='queued')continue;
   entry.state={kind:'reading'};
   reading++;
   Promise.resolve().then(()=>source.read(uri)).then(data=>finish(uri,entry,data),()=>finish(uri,entry,null));
  }
 }

 /** Tells the listener once the image is ready, or null when it cannot be opened. Returns the release. */
 function acquire(uri:string,listener:Listener<Image>){
  let entry=entries.get(uri);
  if(!entry){
   entry={state:{kind:'queued'},listeners:new Set()};
   entries.set(uri,entry);
   queue.push(uri);
  }
  const held=entry;
  held.listeners.add(listener);
  if(held.state.kind==='ready')listener(held.state.image);
  else pump();
  return()=>{
   held.listeners.delete(listener);
   if(held.listeners.size>0||entries.get(uri)!==held)return;
   // A read under way stays, so a view that asks again shares it instead of starting another.
   if(held.state.kind==='reading')return;
   // Images are released to the garbage collector rather than disposed, because a canvas that is
   // unmounting in the same commit may still draw them once.
   entries.delete(uri);
   const queued=queue.lastIndexOf(uri);
   if(queued>=0)queue.splice(queued,1);
  };
 }

 function peek(uri:string){
  const entry=entries.get(uri);
  return entry?.state.kind==='ready'?entry.state.image:undefined;
 }

 return {acquire,peek};
}
