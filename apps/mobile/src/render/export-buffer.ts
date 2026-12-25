type BufferState={kind:'empty'}|{kind:'active';pixels:Uint8Array}|{kind:'cached';pixels:Uint8Array;timer:ReturnType<typeof setTimeout>};

const idleTime=5000;

/**
 * Hermes frees large typed arrays only on its next collection, so a fresh buffer per export piles up
 * 200 MB per 50 MP photo during batches. Back-to-back exports reuse one buffer. Once they stop, `onIdle`
 * returns what they left in native caches, so a batch does not pay for filling them again on every photo.
 */
export function createExportBuffer(onIdle:()=>void){
 let buffer:BufferState={kind:'empty'};
 /** Timers stop while the app is in the background, so leaving the app calls this too. */
 function drop(){
  if(buffer.kind!=='cached')return;
  clearTimeout(buffer.timer);
  buffer={kind:'empty'};
  onIdle();
 }
 return {
  take(size:number){
   if(buffer.kind==='cached')clearTimeout(buffer.timer);
   const pixels=buffer.kind!=='empty'&&buffer.pixels.length===size?buffer.pixels:new Uint8Array(size);
   buffer={kind:'active',pixels};
   return pixels;
  },
  release(){
   if(buffer.kind==='active')buffer={kind:'cached',pixels:buffer.pixels,timer:setTimeout(drop,idleTime)};
  },
  drop,
 };
}
