import {rasterOf,type MaskStroke,type RasterArea} from './mask-model';
import {applyStroke,emptyArea,invertArea,resize,type Distances} from './mask-raster';

type Entry={raster:string|undefined;inverted:boolean;strokes:readonly MaskStroke[];area:Distances};
const starts=(strokes:readonly MaskStroke[],start:readonly MaskStroke[])=>start.length<=strokes.length&&start.every((stroke,i)=>stroke===strokes[i]);

/**
 * Finished areas. A new stroke starts from the area without it, so painting costs one stroke however many came
 * before, and sliders find everything ready.
 */
export function createAreaCache(read:(uri:string)=>Promise<Distances>,entryLimit=12,fileLimit=6){
 const files=new Map<string,Distances>();
 const entries:Entry[]=[];
 const failed=new Set<string>();
 function keep(entry:Entry){
  const index=entries.indexOf(entry);
  if(index>=0)entries.splice(index,1);
  entries.push(entry);
  if(entries.length>entryLimit)entries.shift();
  return entry.area;
 }
 /** The area with its strokes, or undefined when it needs a file or more than `budget` strokes. */
 function now(area:RasterArea,width:number,height:number,budget=2):Distances|undefined{
  const raster=rasterOf(area),inverted=area.kind==='Fondo',{strokes}=area;
  let best:Entry|undefined;
  for(const entry of entries){
   if(entry.raster===raster&&entry.inverted===inverted&&entry.area.width===width&&entry.area.height===height&&
    starts(strokes,entry.strokes)&&(!best||entry.strokes.length>best.strokes.length))best=entry;
  }
  if(best?.strokes.length===strokes.length)return keep(best);
  const done=best?.strokes.length??0;
  if(strokes.length-done>budget)return;
  let result=best?.area;
  if(!result){
   const file=raster===undefined?undefined:files.get(raster);
   if(raster!==undefined&&!file)return;
   result=file?resize(file,width,height):emptyArea(width,height);
   if(inverted)result=invertArea(result);
  }
  for(const stroke of strokes.slice(done))result=applyStroke(result,stroke);
  return keep({raster,inverted,strokes,area:result});
 }
 /** Makes `now` succeed for the area. A file that failed once is not read again on every slider step. */
 async function prepare(area:RasterArea,width:number,height:number,pause:()=>Promise<void>,retry=false):Promise<Distances>{
  const ready=now(area,width,height);
  if(ready)return ready;
  const raster=rasterOf(area);
  if(raster!==undefined&&!files.has(raster)){
   if(failed.has(raster)&&!retry)throw new Error('Falta el archivo de una máscara. Elimínala o vuelve a detectarla.');
   try{files.set(raster,await read(raster));failed.delete(raster);}
   catch(error){failed.add(raster);throw error;}
   if(files.size>fileLimit)for(const key of files.keys()){files.delete(key);break;}
  }
  for(let count=0;count<=area.strokes.length;count+=2){
   const partial=now({...area,strokes:area.strokes.slice(0,count)},width,height);
   // The file can leave the cache while another area loads.
   if(!partial)return prepare(area,width,height,pause,retry);
   if(count)await pause();
  }
  return now(area,width,height)??prepare(area,width,height,pause,retry);
 }
 return {now,prepare};
}
