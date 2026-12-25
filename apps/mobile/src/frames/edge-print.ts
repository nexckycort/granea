import {glyphHeight,writeText,type Stroke} from './edge-font';
import {filmLayout,type FilmKind} from './film-geometry';

export type EdgePrint={film:FilmKind;/** Frame number. */number:number;label:string;width:number;height:number};

/** Texels per millimetre. Strokes are stored as distances, which stay sharp when an export enlarges them. */
export const printDensity=16;
/** Millimetres next to each edge that carry print. The top edge goes in red and the bottom one in green. */
export const printBand=2.5;
/** Distances beyond this, in millimetres, are stored as nothing. */
export const printReach=.25;
/** Height of the capitals, their centre from the edge of the film, and half the thickness of a stroke. */
export const lettering:Record<FilmKind,{height:number;centre:number;weight:number}>={
 'film-135':{height:1.08,centre:1.08,weight:.08},
 'film-120':{height:1.35,centre:1.4,weight:.1},
 'film-4x5':{height:1.2,centre:1.25,weight:.09},
};
const longest=250;

type Item={text:string;/** Millimetres from the middle of the frame. */at:number;edge:'top'|'bottom'};

/** What each edge says. The numbers of 35 mm film come every half frame, printed before anyone takes a photo. */
export function printItems({film,number,label}:EdgePrint,length:number):Item[]{
 const top=(text:string,at:number):Item=>({text,at,edge:'top'}),bottom=(text:string,at:number):Item=>({text,at,edge:'bottom'});
 switch(film){
  case 'film-135':{
   const numbers=[-2,-1,0,1,2].flatMap(step=>{
    const frame=number+Math.floor(step/2);
    return frame<0?[]:[bottom('▸ '+frame+(step%2?'A':''),step*19)];
   });
   return [...(length>80?[top(label,-28.5),top(label,28.5)]:[top(label,0)]),...numbers];
  }
  case 'film-120':return [top(label,0),...[-1,1].flatMap(side=>[top('|||',side*(length/2-5)),bottom('▸',side*length/4)]),bottom(String(number),0)];
  case 'film-4x5':return [top(label,0),bottom(String(number),0)];
 }
}

/** Every stroke in millimetres from the start of the film, with the rows measured from the inside of its band. */
export function printStrokes(print:EdgePrint,length:number){
 const {height,centre}=lettering[print.film];
 const unit=height/glyphHeight;
 return printItems(print,length).flatMap(({text,at,edge})=>{
  const {strokes,width}=writeText(text);
  const left=length/2+at-width*unit/2;
  // Half a word at the end of the film looks like a mistake.
  if(left<1||left+width*unit>length-1)return [];
  const top=(edge==='top'?centre:printBand-centre)-height/2;
  const place=([x,y]:Stroke[0]):Stroke[0]=>[left+x*unit,top+y*unit];
  return strokes.map(([from,to])=>({edge,from:place(from),to:place(to)}));
 });
}

/** RGBA pixels with the distance to the nearest stroke, brightest on the stroke. */
export function printPixels(print:EdgePrint){
 const length=Math.min(longest,filmLayout(print.film,print.width,print.height).length);
 const width=Math.ceil(length*printDensity),height=printBand*printDensity;
 const pixels=new Uint8Array(width*height*4);
 for(let i=3;i<pixels.length;i+=4)pixels[i]=255;
 for(const {edge,from,to} of printStrokes(print,length)){
  const [ax,ay]=from,dx=to[0]-ax,dy=to[1]-ay,squared=dx*dx+dy*dy,channel=edge==='top'?0:1;
  const first=(a:number,b:number)=>Math.max(0,Math.floor((Math.min(a,b)-printReach)*printDensity));
  const last=(a:number,b:number,limit:number)=>Math.min(limit,Math.ceil((Math.max(a,b)+printReach)*printDensity));
  for(let row=first(ay,to[1]);row<last(ay,to[1],height);row++)for(let column=first(ax,to[0]);column<last(ax,to[0],width);column++){
   const x=(column+.5)/printDensity-ax,y=(row+.5)/printDensity-ay;
   const along=squared?Math.min(1,Math.max(0,(x*dx+y*dy)/squared)):0;
   const offX=x-along*dx,offY=y-along*dy;
   const near=Math.round(255*(1-Math.sqrt(offX*offX+offY*offY)/printReach));
   const index=(row*width+column)*4+channel;
   if(near>pixels[index]!)pixels[index]=near;
  }
 }
 return {pixels,width,height};
}
