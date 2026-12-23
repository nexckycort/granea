import {cropSize,type Photo} from '../editor/model';
import {C} from '../theme/theme';
import type {YearPage} from './year-review';

export const yearFormats=['Historia 9:16','Publicación 3:4'] as const;
export type YearFormat=typeof yearFormats[number];
/** Pages are laid out on a 1080 wide sheet and exported at 1440, the widest size social apps keep. */
export const pageWidth=1080;
export const exportScale=4/3;
export const yearPageHeight=(format:YearFormat)=>format==='Historia 9:16'?1920:1440;

export type Box={x:number;y:number;width:number;height:number};
export type PageText={text:string;x:number;y:number;size:number;font:'serif'|'sans';color:string;align:'left'|'center'|'right';maxWidth:number};
export type PageLayout={
 key:string;height:number;background:string;
 /** What a screen reader says, which leaves out the film edge. */
 label:string;
 shapes:(Box&{color:string;radius:number})[];
 texts:PageText[];
 photos:(Box&{photo:Photo;slot:'cover'|'pick'})[];
};
/** Everything the pages say, already in the language of the user. */
export type YearWords={
 year:string;kicker:string;summary:string;closing:string;stats:readonly string[];
 month:(month:number)=>string;initial:(month:number)=>string;photos:(count:number)=>string;
};

const margin=72,gap=20,band=76;

const area=(cells:readonly Box[])=>cells.reduce((sum,{width,height})=>sum+width*height,0);
const turned=({x,y,width,height}:Box):Box=>({x:y,y:x,width:height,height:width});

/** Fits whole photos in the box, in rows or in columns, without cropping them. Keeps what covers the most paper. */
export function arrange(aspects:readonly number[],box:Box,space=gap):Box[]{
 const across=rows(aspects,box,space),down=rows(aspects.map(aspect=>1/aspect),turned(box),space).map(turned);
 return area(down)>area(across)+1?down:across;
}

/** Tries every way of breaking a handful of photos into rows of one height, as wide as the box when they fit. */
function rows(aspects:readonly number[],box:Box,space=gap):Box[]{
 let best:Box[]=[];
 for(let breaks=0;breaks<2**Math.max(0,aspects.length-1);breaks++){
  const lines:number[][]=[[]];
  aspects.forEach((aspect,index)=>{
   lines.at(-1)!.push(aspect);
   if(index<aspects.length-1&&breaks>>index&1)lines.push([]);
  });
  const heights=lines.map(line=>(box.width-space*(line.length-1))/line.reduce((sum,aspect)=>sum+aspect,0));
  const free=box.height-space*(lines.length-1);
  const shrink=Math.min(1,free/heights.reduce((sum,height)=>sum+height,0));
  const total=heights.reduce((sum,height)=>sum+height*shrink,space*(lines.length-1));
  let y=box.y+(box.height-total)/2;
  const cells:Box[]=[];
  for(const [index,line] of lines.entries()){
   const height=heights[index]!*shrink;
   const width=line.reduce((sum,aspect)=>sum+aspect*height,space*(line.length-1));
   let x=box.x+(box.width-width)/2;
   for(const aspect of line){
    cells.push({x,y,width:aspect*height,height});
    x+=aspect*height+space;
   }
   y+=height+space;
  }
  if(area(cells)>area(best))best=cells;
 }
 return best;
}

function aspectOf(photo:Photo){
 const {w,h}=cropSize(photo.width,photo.height,photo.edit);
 return w/h;
}

/** Black film edge with its perforations and the frame number in amber. */
function filmEdge(height:number,frame:number):Pick<PageLayout,'shapes'|'texts'>{
 const shapes:PageLayout['shapes']=[],texts:PageText[]=[];
 for(const top of [0,height-band]){
  shapes.push({x:0,y:top,width:pageWidth,height:band,color:C.black,radius:0});
  for(let x=12;x<pageWidth;x+=60)shapes.push({x,y:top+14,width:36,height:24,color:C.paper,radius:6});
 }
 const label=(text:string,x:number,y:number):PageText=>({text,x,y,size:20,font:'sans',color:C.amber,align:'left',maxWidth:200});
 for(const y of [64,height-12])texts.push(label(String(frame),margin,y),label(frame+'A',margin+pageWidth/2,y));
 return {shapes,texts};
}

/** Story controls cover the top and the bottom of the screen, so nothing that matters goes there. */
function safeArea(format:YearFormat){
 const story=format==='Historia 9:16';
 return {top:story?230:120,bottom:yearPageHeight(format)-(story?250:120)};
}

export function pageLayout(page:YearPage,index:number,format:YearFormat,words:YearWords,counts:readonly number[]):PageLayout{
 const height=yearPageHeight(format),{top,bottom}=safeArea(format),width=pageWidth-margin*2;
 const {shapes,texts}=filmEdge(height,index+1);
 const text=(value:string,x:number,y:number,size:number,options:Partial<PageText>={})=>{
  texts.push({text:value,x,y,size,font:'sans',color:C.paper,align:'left',maxWidth:width,...options});
 };
 const photos:PageLayout['photos']=[];
 const label=()=>texts.filter(item=>item.color!==C.muted&&item.size>20).map(item=>item.text).join(', ');
 if(page.kind==='month'){
  text(words.month(page.month),margin,top+96,136,{font:'serif',color:C.black,maxWidth:600});
  text(words.photos(page.total),pageWidth-margin,top+60,28,{color:C.olive,align:'right',maxWidth:300});
  text(page.parts>1?page.part+' / '+page.parts:words.year,pageWidth-margin,top+96,28,{color:C.olive,align:'right',maxWidth:300});
  const box={x:margin,y:top+148,width,height:bottom-top-148};
  arrange(page.photos.map(aspectOf),box).forEach((cell,at)=>photos.push({...cell,photo:page.photos[at]!,slot:'pick'}));
  return {key:'month-'+page.month+'-'+page.part,label:label(),height,background:C.paper,shapes,texts,photos};
 }
 text(page.kind==='cover'?words.kicker:words.closing,margin,top+34,34,{color:C.amber});
 text(words.year,margin+6,top+346,380,{font:'serif'});
 if(page.kind==='cover'){
  text(words.summary,margin,bottom,32,{color:C.sand});
  if(page.photo){
   const border=18;
   const box={x:margin+border,y:top+396+border,width:width-border*2,height:bottom-top-396-72-border*2};
   const [print]=arrange([aspectOf(page.photo)],box);
   if(print){
    // The print sits on the left margin, under the year.
    const cell={...print,x:box.x};
    shapes.push({x:cell.x-border,y:cell.y-border,width:cell.width+border*2,height:cell.height+border*2,color:C.paper,radius:4});
    photos.push({...cell,photo:page.photo,slot:'cover'});
   }
  }
  return {key:'cover',label:label(),height,background:C.black,shapes,texts,photos};
 }
 const statsTop=bottom-(words.stats.length-1)*58;
 words.stats.forEach((line,at)=>text(line,margin,statsTop+at*58,38,{color:at?C.sand:C.paper}));
 // One bar per month, like the light meter reading of the whole year.
 const base=statsTop-150,room=base-(top+420),step=width/12,most=Math.max(1,...counts);
 counts.forEach((count,month)=>{
  const bar=count?Math.max(14,room*count/most):4;
  shapes.push({x:margin+month*step+8,y:base-bar,width:step-16,height:bar,color:count?C.amber:C.olive,radius:Math.min(6,bar/2)});
  text(words.initial(month),margin+(month+.5)*step,base+44,26,{color:C.muted,align:'center',maxWidth:step});
 });
 return {key:'closing',label:label(),height,background:C.black,shapes,texts,photos};
}
