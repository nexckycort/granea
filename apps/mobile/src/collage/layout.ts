import type {Photo} from "../editor/model";
export const formats=['Post','Carrusel','Historia'] as const;
export const designs=['Una instantánea','Dúo','Álbum','Fotomatón'] as const;
export const frames=['Sin marco','Instantánea'] as const;
export type Format=typeof formats[number];
export type Design=typeof designs[number];
export type Box={x:number;y:number;width:number;height:number};
export type Picture={source?:Photo;uri:string;preview:string;sourceWidth?:number;sourceHeight?:number;zoom:number;horizontal:number;vertical:number};
export type Project={
 format:Format;design:Design;framed:boolean;pages:number;photos:(Picture|null)[];
};
export type Slot=Box&{angle:number;index:number;inset:number};

export const capacity=(design:Design)=>designs.indexOf(design)+1;
export const pageHeight=(format:Format)=>format==='Historia'?1920:1350;
export function start(format:Format,design:Design):Project{
 return {format,design,framed:true,pages:format==='Carrusel'?2:1,photos:[]};
}
export function pageCount(p:Project){
 return p.format==='Post'?1:Math.max(p.pages,Math.ceil(p.photos.length/capacity(p.design)));
}
export function changeDesign(p:Project,design:Design):Project{
 return {...p,design,photos:p.photos.filter(photo=>photo!=null)};
}
export function insert(p:Project,items:Picture[],target?:number):Project{
 const photos=[...p.photos];
 let i=target??0;
 for(const item of items){
  if(target===undefined)while(photos[i])i++;
  while(photos.length<i)photos.push(null);
  photos[i++]=item;
 }
 return {...p,photos};
}

function layout(design:Design,n:number,cross:boolean):number[][]{
 if(design==='Fotomatón'){
  const columns=Math.ceil(n/4);
  const width=Math.min(.48,.88/columns);
  return Array.from({length:n},(_,i)=>[
   .5-width*columns/2+Math.floor(i/4)*width+.008,.04+i%4*.23,width-.016,.218,0,
  ]);
 }
 if(n===1)return [[.115,.145,.77,.71,0]];
 if(n===2&&design==='Dúo')return [[.055,.21,.43,.58,0],[.515,.21,.43,.58,0]];
 if(n===3&&design==='Álbum')return [
  [.09,.085,.58,.46,-5],[.16,.505,.55,.415,4],[cross?.66:.47,.285,.46,.43,7],
 ];
 // A post stays on one page even when switching to a template with fewer frames.
 const hero=design==='Una instantánea';
 const count=n-Number(hero);
 const columns=Math.ceil(Math.sqrt(count));
 const rows=Math.ceil(count/columns);
 const top=hero?.5:.07;
 const result=hero?[[.12,.055,.76,.43,0]]:[];
 for(let i=0;i<count;i++){
  const row=Math.floor(i/columns);
  const w=.88/Math.min(columns,count-row*columns),h=(.94-top)/rows;
  const gap=design==='Álbum'?-.018:.012;
  result.push([.06+i%columns*w+gap,top+row*h+gap,w-2*gap,h-2*gap,i%2?4:-4]);
 }
 return result;
}

export function slots(p:Project,page:number):Slot[]{
 const count=capacity(p.design);
 const n=p.format==='Post'?Math.max(count,p.photos.length):count;
 const cross=p.format==='Carrusel'&&page<pageCount(p)-1;
 const h=pageHeight(p.format);
 return layout(p.design,n,cross).map(([x,y,w,height,angle],i)=>({
  index:page*count+i,x:x*1080,y:y*h,width:w*1080,height:height*h,
  angle:p.framed&&p.design==='Álbum'?angle:0,
  inset:p.framed?Math.min(w*1080,height*h)*.046:0,
 }));
}

export function visibleSlots(p:Project,page:number){
 const previous=page>0&&p.format==='Carrusel'&&p.design==='Álbum'
  ?slots(p,page-1).slice(-1).map(slot=>({...slot,x:slot.x-1080})):[];
 return [...previous,...slots(p,page)];
}

export function aperture(slot:Slot):Box{
 const {inset,width,height}=slot;
 return {x:inset,y:inset,width:width-2*inset,height:height-4*inset};
}
export function crop(box:Box,width:number,height:number,p:Picture):Box{
 const scale=Math.max(box.width/width,box.height/height)*p.zoom;
 const w=width*scale,h=height*scale;
 return {x:box.x+(box.width-w)*(1+p.horizontal)/2,y:box.y+(box.height-h)*(1+p.vertical)/2,width:w,height:h};
}
export type Framing=Pick<Picture,'zoom'|'horizontal'|'vertical'>;
/** The framing after the fingers move a photo by `x` and `y` and stretch it around the middle of its window. */
export function reframed(box:Box,width:number,height:number,p:Picture,move:{x:number;y:number;stretch:number},most:number):Framing{
 const zoom=Math.min(most,Math.max(1,p.zoom*move.stretch));
 const old=crop(box,width,height,p),next=crop(box,width,height,{...p,zoom});
 const ratio=zoom/p.zoom;
 const along=(start:number,room:number,from:number,size:number,by:number,kept:number)=>{
  const spare=size-room;
  // A photo that just fits its window has nowhere to go.
  if(spare<.5)return kept;
  const middle=start+room/2;
  const place=middle+(from-middle)*ratio+by;
  return Math.min(1,Math.max(-1,2*(start-place)/spare-1));
 };
 return {
  zoom,
  horizontal:along(box.x,box.width,old.x,next.width,move.x,p.horizontal),
  vertical:along(box.y,box.height,old.y,next.height,move.y,p.vertical),
 };
}
export function filename(id:string,page:number,total:number){
 return 'Granea-'+id+(total>1?'-'+String(page+1).padStart(2,'0'):'')+'.jpg';
}
