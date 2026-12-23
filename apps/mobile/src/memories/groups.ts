import {cropSize,type Photo} from '../editor/model';
import {captureDate} from '../library/capture-date';

export const categories=['Por mes','Tu año','Hace un año','Favoritas','Rollos'] as const;
export type Category=typeof categories[number];
export const templates=['Hoja de contactos','Historia'] as const;
export type Template=typeof templates[number];
export type Memory={id:string;photos:Photo[]};

/** The bundled samples are nobody's memories, so they only count once the user marks them as favorites. */
export function collections(photos:Photo[],category:Category,now:Date):Memory[]{
 const groups=new Map<string,Photo[]>();
 for(const photo of photos){
  if(category==='Favoritas'?!photo.favorite:photo.sample)continue;
  const date=new Date(captureDate(photo));
  if(!Number.isFinite(date.getTime()))continue;
  if(category==='Hace un año'&&(date.getFullYear()!==now.getFullYear()-1||date.getMonth()!==now.getMonth()))continue;
  const roll=category==='Rollos';
  if(roll&&!photo.albumId?.startsWith('roll-'))continue;
  const id=roll?photo.albumId!:category==='Tu año'?String(date.getFullYear()):date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0');
  const list=groups.get(id);
  if(list)list.push(photo);else groups.set(id,[photo]);
 }
 const entries=Array.from(groups,([id,items])=>({id,photos:items.sort((a,b)=>captureDate(b)-captureDate(a))}));
 return entries.sort((a,b)=>captureDate(b.photos[0])-captureDate(a.photos[0]));
}

export const pageCapacity=(template:Template)=>template==='Historia'?6:12;
export const pageColumns=(template:Template)=>template==='Historia'?2:3;
export const pageHeight=(template:Template)=>template==='Historia'?1920:1350;
export function layout(photos:Photo[],template:Template){
 if(!photos.length)return [];
 const columns=Math.min(photos.length,pageColumns(template));
 const rows=Math.ceil(photos.length/columns);
 const gap=18;
 const w=(1080-gap*(columns+1))/columns;
 const h=(pageHeight(template)-gap*(rows+1))/rows;
 return photos.map((photo,index)=>{
  const size=cropSize(photo.width,photo.height,photo.edit);
  const scale=Math.min(w/size.w,h/size.h);
  const width=size.w*scale,height=size.h*scale;
  const x=gap+index%columns*(w+gap)+(w-width)/2;
  const y=gap+Math.floor(index/columns)*(h+gap)+(h-height)/2;
  return {photo,x,y,width,height};
 });
}
