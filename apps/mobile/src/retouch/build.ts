import {pause,timerPause} from '../lib/pause';
import {withResources} from '../render/resources';
import type {SkImage} from '@shopify/react-native-skia';
import {referenceColor} from './color';
import {completeHole} from './complete';
import type {Offsets} from './erase';
import {makeField} from './field';
import type {HairSelector} from './hair-mask';
import {healOffset} from './heal';
import {blendPatch,patchBox} from './membrane';
import type {Face} from '../makeup/face';
import {clip,grow,normalized,scaled,strokeBounds,type Box,type Operation,type Settings,type Stroke,type Tool} from './model';
import {readArea,readMask,shrinkArea} from './raster';
import {rebuildHole} from './rebuild';
import {smoothTone} from './smooth';
import {underEyeTone} from './tone';

const maskMargin=1.5;
const cells=(area:Box,size:number)=>({cols:Math.max(1,Math.round(area.width/size)),rows:Math.max(1,Math.round(area.height/size))});
const noSource=()=>new Error('No hay suficiente zona limpia alrededor. Usa un pincel más pequeño o clona a mano.');

/** Hides what the strokes cover. A blemish takes one clean patch; an object is rebuilt from many. */
async function patch(image:SkImage,strokes:Stroke[],erase:boolean,cancelled:()=>boolean):Promise<Operation|undefined>{
 const width=image.width(),height=image.height();
 const hole=strokeBounds(strokes,width,height);
 const size=Math.max(hole.width,hole.height),side=Math.min(width,height);
 // A standing person may take the whole height if there is enough scene beside them.
 const slim=erase&&Math.min(hole.width,hole.height)<side*.55&&size<Math.max(width,height)*.95;
 if(size>side*(erase?.95:.6)&&!slim)throw new Error('La zona es demasiado grande. Retoca un área más pequeña o hazlo por partes.');
 const cell=Math.max(1,size/(erase?72:44));
 const window=clip(grow(hole,Math.max(size*(erase?.95:1.6),cell*36)),width,height);
 const {cols,rows}=cells(window,cell);
 const field=makeField(readArea(image,window,cols,rows),readMask(strokes,window,width,height,cols,rows,true),cols,rows);
 let offsets:Offsets|undefined;
 if(erase){
  // Copies are lined up on a finer grid, as far as the photo and the shared surface have detail.
  const scale=[4,2,1].find(value=>value<=cell&&Math.max(cols,rows)*value<=1024)??1;
  const detail={pixels:readArea(image,window,cols*scale,rows*scale),cols:cols*scale,rows:rows*scale,scale};
  offsets=await rebuildHole(field,detail,cancelled);
  if(cancelled())return;
  if(!offsets){
   // This other search draws on the GPU, which the first one may have reached in the background.
   await timerPause();
   if(cancelled())return;
   offsets=await completeHole(field,cancelled);
   if(cancelled())return;
  }
 }else{
  await pause();
  if(cancelled())return;
  const found=healOffset(field);
  if(found)offsets={dx:new Float32Array(cols*rows).fill(found[0]),dy:new Float32Array(cols*rows).fill(found[1])};
 }
 await pause();
 if(cancelled())return;
 const result=offsets&&await blendPatch(field,offsets.dx,offsets.dy,erase?48:100,erase?.03:0,cancelled);
 // All of this may end in the background. What follows draws on the GPU.
 await timerPause();
 if(cancelled())return;
 if(!result)throw noSource();
 return {
  kind:'patch',strokes,offsets:result.offsets,tone:result.tone,range:result.range,
  grid:{cols:result.cols,rows:result.rows,box:normalized(patchBox(result,window,cols,rows),width,height)},
 };
}

function tone(image:SkImage,stroke:Stroke,tool:'Suavizar'|'Ojeras',amount:number):Operation{
 const width=image.width(),height=image.height(),side=Math.min(width,height);
 // Dark circles are compared with the skin around the mark, so their window is wider.
 const area=strokeBounds([stroke],width,height,tool==='Ojeras'?2.6:maskMargin);
 const cell=Math.max(1,Math.max(area.width,area.height)/(tool==='Ojeras'?80:170));
 const {cols,rows}=cells(area,cell);
 const radius=stroke.radius*side/cell;
 const result=tool==='Suavizar'
  ?withResources(own=>smoothTone(own(shrinkArea(image,area,cols,rows)),radius,Math.max(.7,side*.0021/cell)))
  :underEyeTone(readArea(image,area,cols,rows),readMask([stroke],area,width,height,cols,rows,false),cols,rows,radius);
 if(!result)throw noSource();
 return {kind:'tone',strokes:[stroke],amount,...result,grid:{cols,rows,box:normalized(area,width,height)}};
}

function reference(image:SkImage,stroke:Stroke,brightest?:number){
 const width=image.width(),height=image.height();
 const area=strokeBounds([stroke],width,height);
 const {cols,rows}=cells(area,Math.max(1,Math.max(area.width,area.height)/96));
 return referenceColor(readArea(image,area,cols,rows),readMask([stroke],area,width,height,cols,rows,false),brightest);
}

/** Strokes with one brush build a single operation, so overlapping marks do not dye the hair twice. */
const joins=(last:Operation|undefined,tool:Tool)=>
 last!==undefined&&(last.kind==='hair'&&tool==='Cabello'||last.kind==='teeth'&&tool==='Dientes');

/** Hair of another shade gets its own operation, so what is taken away must leave all of them. */
function trailingHair(operations:Operation[]){
 let count=0;
 while(operations.at(-1-count)?.kind==='hair')count++;
 return count;
}

/**
 * Adds a brush mark to the list of operations. `render` gives the image that a list produces, and
 * `open` is true while the tool of the last operation is still in use.
 */
export async function addStrokes({operations,strokes,tool,settings,offset,open,render,cancelled}:{
 operations:Operation[];strokes:Stroke[];tool:Tool;settings:Settings;offset?:{dx:number;dy:number};open:boolean;
 render:(operations:Operation[])=>SkImage;cancelled:()=>boolean;
}):Promise<Operation[]|undefined>{
 const stroke=strokes[0];
 if(!stroke)return;
 const amount=settings.amount/100;
 if(tool==='Clonar')return offset&&[...operations,{kind:'clone',strokes,...offset,amount}];
 if(tool==='Corrector'||tool==='Borrar'){
  const made=await patch(render(operations),strokes,tool==='Borrar',cancelled);
  return made&&[...operations,made];
 }
 if(tool==='Cabello'&&stroke.erase){
  const count=trailingHair(operations);
  return count?operations.map((item,i)=>i<operations.length-count?item:{...item,strokes:[...item.strokes,...strokes]}):undefined;
 }
 if(tool==='Suavizar'||tool==='Ojeras')return [...operations,tone(render(operations),stroke,tool,amount)];
 // Strokes over an automatic selection refine it, even after undoing or changing tools.
 const previous=operations.at(-1),last=open||previous?.kind==='hair'&&previous.selection?previous:undefined;
 const before=joins(last,tool)?operations.slice(0,-1):operations;
 const color=reference(render(before),stroke,tool==='Dientes'?.5:1);
 if(!color)return;
 if(last&&joins(last,tool)&&(last.kind==='teeth'||last.kind==='hair')){
  // A clearly different shade of hair needs its own reference, or edge protection would skip it.
  const gap=Math.hypot((color[0]-last.reference[0])*.6,(color[1]-last.reference[1])*2.4,(color[2]-last.reference[2])*2.4);
  if(gap<.07)return [...before,{...last,strokes:[...last.strokes,...strokes]}];
 }
 return [...operations,tool==='Dientes'?{kind:'teeth',strokes,reference:color,amount}
  :{kind:'hair',strokes,reference:color,amount,color:settings.color,reach:settings.reach/100}];
}

/** Dyes the hair that `select` finds. Strokes painted before stay as refinements of the selection. */
export async function addHairSelection({operations,face,settings,open,select,render,cancelled}:{
 operations:Operation[];face:Face;settings:Settings;open:boolean;select:HairSelector;
 render:(operations:Operation[])=>SkImage;cancelled:()=>boolean;
}):Promise<Operation[]|undefined>{
 const last=operations.at(-1),current=last?.kind==='hair'&&(open||last.selection)?last:undefined;
 const before=current?operations.slice(0,-1):operations,image=render(before);
 const width=image.width(),height=image.height();
 const read=(box:Box,cols:number,rows:number)=>readArea(image,scaled(box,width,height),cols,rows);
 const selection=await select({face,width,height,read,cancelled});
 // The selection may end in the background. What follows draws on the GPU.
 await timerPause();
 if(cancelled())return;
 const color=selection&&referenceColor(read(selection.box,selection.cols,selection.rows),selection.alpha);
 if(!color)throw new Error('No se distinguió el cabello en esta foto. Píntalo con el pincel.');
 return [...before,{
  kind:'hair',strokes:current?.strokes??[],selection,reference:color,
  amount:settings.amount/100,color:settings.color,reach:settings.reach/100,
 }];
}
