type BufferState={kind:'empty'}|{kind:'active';pixels:Uint8Array}|{kind:'cached';pixels:Uint8Array;timer:ReturnType<typeof setTimeout>};

const idleTime=5000;

/**
 * Hermes frees large typed arrays only on its next collection, so a fresh buffer per export piles up
 * 200 MB per 50 MP photo during batches. Back-to-back exports reuse one buffer. `purge` empties native caches
 * before the first one, because importing or opening a photo leaves it decoded there, and once they stop. A batch
 * does not pay for filling them again on every photo.
 * `collect` frees a buffer of another size before its replacement exists, as when the last effect of a photo
 * renders in strips after others that needed all of it.
 */
export function createExportBuffer(purge:()=>void,collect:()=>void){
 let buffer:BufferState={kind:'empty'};
 /** Timers stop while the app is in the background, so leaving the app calls this too. */
 function drop(){
  if(buffer.kind!=='cached')return;
  clearTimeout(buffer.timer);
  buffer={kind:'empty'};
  purge();
 }
 return {
  take(size:number){
   if(buffer.kind==='cached')clearTimeout(buffer.timer);
   if(buffer.kind==='empty'||buffer.pixels.length!==size){
    const free=buffer.kind==='empty'?purge:collect;
    buffer={kind:'empty'};
    free();
    buffer={kind:'active',pixels:new Uint8Array(size)};
   }else buffer={kind:'active',pixels:buffer.pixels};
   return buffer.pixels;
  },
  release(){
   if(buffer.kind==='active')buffer={kind:'cached',pixels:buffer.pixels,timer:setTimeout(drop,idleTime)};
  },
  drop,
 };
}
