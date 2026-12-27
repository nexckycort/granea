import {rasterOf,type MaskStroke,type RasterArea} from './mask-model';
import {applyStroke,emptyArea,invertArea,resize,type Distances} from './mask-raster';

/** `partial` entries are steps on the way to a finished area. They only save work, so they leave the cache first. */
type Entry={raster:string|undefined;inverted:boolean;strokes:readonly MaskStroke[];area:Distances;partial:boolean};
const starts=(strokes:readonly MaskStroke[],start:readonly MaskStroke[])=>start.length<=strokes.length&&start.every((stroke,i)=>stroke===strokes[i]);
const replay=(area:Distances,strokes:readonly MaskStroke[])=>strokes.reduce(applyStroke,area);
/** Strokes replayed without a pause. */
const batch=2;

/**
 * Finished areas. A new stroke starts from the area without it, so painting costs one stroke however many came
 * before, and sliders find everything ready.
 */
export function createAreaCache(read:(uri:string)=>Promise<Distances>,entryLimit=12,fileLimit=6){
 const files=new Map<string,Distances>();
 const entries:Entry[]=[];
 const failed=new Set<string>();
 let turn:Promise<unknown>=Promise.resolve();
 function keep(entry:Entry){
  const index=entries.indexOf(entry);
  if(index>=0)entries.splice(index,1);
  if(entries.length>=entryLimit)entries.splice(Math.max(0,entries.findIndex(item=>item.partial)),1);
  entries.push(entry);
  return entry.area;
 }
 /** The entry that already has the most strokes of the area. */
 function closest(area:RasterArea,width:number,height:number){
  const raster=rasterOf(area),inverted=area.kind==='Fondo';
  let best:Entry|undefined;
  for(const entry of entries){
   if(entry.raster===raster&&entry.inverted===inverted&&entry.area.width===width&&entry.area.height===height&&
    starts(area.strokes,entry.strokes)&&(!best||entry.strokes.length>best.strokes.length))best=entry;
  }
  return best;
 }
 /** The area before any stroke, or undefined when its file is not in memory. */
 function unpainted(area:RasterArea,width:number,height:number){
  const raster=rasterOf(area),file=raster===undefined?emptyArea(width,height):files.get(raster);
  if(!file)return;
  const base=resize(file,width,height);
  return area.kind==='Fondo'?invertArea(base):base;
 }
 /** The area with its strokes, or undefined when it needs a file or more than one batch of strokes. */
 function now(area:RasterArea,width:number,height:number):Distances|undefined{
  const best=closest(area,width,height),{strokes}=area,done=best?.strokes.length??0;
  if(best&&done===strokes.length){best.partial=false;return keep(best);}
  if(strokes.length-done>batch)return;
  const start=best?.area??unpainted(area,width,height);
  if(!start)return;
  return keep({raster:rasterOf(area),inverted:area.kind==='Fondo',strokes,area:replay(start,strokes.slice(done)),partial:false});
 }
 async function load(raster:string,retry:boolean){
  if(files.has(raster))return;
  if(failed.has(raster)&&!retry)throw new Error('Falta el archivo de una máscara. Elimínala o vuelve a detectarla.');
  try{files.set(raster,await read(raster));failed.delete(raster);}
  catch(error){failed.add(raster);throw error;}
  if(files.size>fileLimit)for(const key of files.keys()){files.delete(key);break;}
 }
 async function build(area:RasterArea,width:number,height:number,pause:()=>Promise<void>,retry:boolean):Promise<Distances>{
  const raster=rasterOf(area),{strokes}=area;
  if(raster!==undefined&&!closest(area,width,height))await load(raster,retry);
  const ready=now(area,width,height);
  if(ready)return ready;
  const best=closest(area,width,height);
  let done=best?.strokes.length??0,result=best?.area??unpainted(area,width,height)!;
  // The progress lives here, so it survives when the cache has no room for it.
  while(strokes.length-done>batch){
   result=replay(result,strokes.slice(done,done+batch));
   done+=batch;
   keep({raster,inverted:area.kind==='Fondo',strokes:strokes.slice(0,done),area:result,partial:true});
   await pause();
  }
  // The preview may have finished it during the last pause.
  return now(area,width,height)??keep({raster,inverted:area.kind==='Fondo',strokes,area:replay(result,strokes.slice(done)),partial:false});
 }
 /**
  * Makes `now` succeed for the area. A file that failed once is not read again on every slider step. Areas are built
  * one at a time, which bounds the memory and lets repeated requests find the area that the first one finished.
  */
 function prepare(area:RasterArea,width:number,height:number,pause:()=>Promise<void>,retry=false):Promise<Distances>{
  const ready=now(area,width,height);
  if(ready)return Promise.resolve(ready);
  const built=turn.then(()=>build(area,width,height,pause,retry));
  turn=built.catch(()=>undefined);
  return built;
 }
 return {now,prepare};
}
