import type {ConfidenceMask} from '../cutout/confidence';
import {cleanRegions,colorEvidence,colorFeatures,neighborLinks,palette,relax,squaredDistance,type Raster} from '../cutout/mask-math';
import {pause} from '../lib/pause';
import type {Face} from '../makeup/face';
import type {Box,HairMask} from './model';

/** What a selector may look at. `read` returns the photo inside a normalized box, at the given size. */
export type HairInput={face:Face;width:number;height:number;read:(box:Box,cols:number,rows:number)=>Uint8Array;cancelled:()=>boolean};
/**
 * Finds the hair of the person in `face`, or nothing when it cannot be told apart. The retouch screen
 * takes any function of this type, so a trained model can replace `findHair`.
 */
export type HairSelector=(input:HairInput)=>Promise<HairMask|undefined>;

/** Long edge of the area that is analysed. */
const edge=176;
type Frame={x:number;y:number;downX:number;downY:number;unit:number;half:number;middle:number};

/** Head position in pixels: origin between the eyes, one unit down to the mouth, tilted with the head. */
function frameOf(face:Face,width:number,height:number):Frame|undefined{
 const center=(points:number[])=>{
  let x=0,y=0;
  for(let i=0;i<points.length;i+=2){x+=points[i]*width;y+=points[i+1]*height;}
  return {x:x*2/points.length,y:y*2/points.length};
 };
 const [a,b]=face.eyes.map(center),mouth=center(face.lipsOuter);
 const x=(a.x+b.x)/2,y=(a.y+b.y)/2,unit=Math.hypot(mouth.x-x,mouth.y-y);
 if(unit<4)return;
 const downX=(mouth.x-x)/unit,downY=(mouth.y-y)/unit;
 let left=Infinity,right=-Infinity;
 for(let i=0;i<face.outline.length;i+=2){
  const side=(face.outline[i]*width-x)*downY-(face.outline[i+1]*height-y)*downX;
  left=Math.min(left,side/unit);right=Math.max(right,side/unit);
 }
 return {x,y,downX,downY,unit,half:Math.max(.7,Math.min(1.5,(right-left)/2)),middle:Math.max(-.7,Math.min(.7,(left+right)/2))};
}

function areaOf({x,y,downX,downY,unit}:Frame,width:number,height:number):Box{
 // The centre sits below the face, because long hair falls down the shoulders.
 const cx=x+downX*unit*.8,cy=y+downY*unit*.8,reach=unit*3.9;
 const left=Math.max(0,cx-reach),top=Math.max(0,cy-reach);
 return {x:left/width,y:top/height,width:(Math.min(width,cx+reach)-left)/width,height:(Math.min(height,cy+reach)-top)/height};
}

const step=(from:number,to:number,value:number)=>{const t=Math.max(0,Math.min(1,(value-from)/(to-from)));return t*t*(3-2*t);};
const bumps=(raster:Raster)=>{
 const {width,height,pixels}=raster,output=new Uint8Array(width*height);
 const light=(i:number)=>pixels[i*4]*.3+pixels[i*4+1]*.59+pixels[i*4+2]*.11;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  let sum=0,squares=0,count=0;
  for(let ny=Math.max(0,y-2);ny<=Math.min(height-1,y+2);ny++)for(let nx=Math.max(0,x-2);nx<=Math.min(width-1,x+2);nx++){
   const value=light(ny*width+nx);sum+=value;squares+=value*value;count++;
  }
  // Relative contrast in steps of about 1.4 times, so dark and fair hair fall in the same ones.
  const contrast=Math.sqrt(Math.max(0,squares/count-(sum/count)**2))/(sum/count+12);
  output[y*width+x]=Math.max(0,Math.min(textures-1,Math.round((Math.log2(contrast+1e-3)+7.5)*2)));
 }
 return output;
};
const textures=16;
/** Log ratio of how typical each amount of texture is of the hair and of the rest. */
function textureEvidence(texture:Uint8Array,weight:Float32Array,importance:Float32Array){
 const inside=new Float32Array(textures).fill(.02),outside=new Float32Array(textures).fill(.02);
 let insideTotal=.02*textures,outsideTotal=.02*textures;
 for(let i=0;i<texture.length;i++){
  const other=(1-weight[i])*importance[i];
  inside[texture[i]]+=weight[i];insideTotal+=weight[i];
  outside[texture[i]]+=other;outsideTotal+=other;
 }
 return Float32Array.from(inside,(_,t)=>{
  const smooth=(values:Float32Array)=>values[t]*2+values[Math.max(0,t-1)]+values[Math.min(textures-1,t+1)];
  return Math.max(-1.5,Math.min(1.5,Math.log(smooth(inside)/insideTotal/(smooth(outside)/outsideTotal))));
 });
}

/** Where hair usually is around a head. `sure` is 1 for certain hair and 2 for places that never are. */
function placeOf(face:Face,frame:Frame,raster:Pick<Raster,"width"|"height">,box:Box,photoWidth:number,photoHeight:number){
 const {width,height}=raster,count=width*height;
 const chance=new Float32Array(count),sure=new Uint8Array(count),importance=new Float32Array(count).fill(1),seed=new Uint8Array(count);
 // Brows have the color and texture of hair, and in a turned head they fall outside the oval.
 const marks=[...face.brows,...face.eyes].flatMap(line=>Array.from({length:line.length/2},(_,i)=>({x:line[i*2]*photoWidth,y:line[i*2+1]*photoHeight})));
 const onFeature=(x:number,y:number)=>marks.some(mark=>Math.hypot(mark.x-x,mark.y-y)<frame.unit*.17);
 for(let row=0,i=0;row<height;row++)for(let column=0;column<width;column++,i++){
  const px=(box.x+(column+.5)/width*box.width)*photoWidth-frame.x,py=(box.y+(row+.5)/height*box.height)*photoHeight-frame.y;
  const u=(px*frame.downY-py*frame.downX)/frame.unit-frame.middle,v=(px*frame.downX+py*frame.downY)/frame.unit;
  // The face from the brows to the chin, narrower than its outline because hair covers its sides.
  const oval=Math.hypot(u/(frame.half*.86),(v-.55)/1.12);
  const forehead=Math.hypot(u/(frame.half*.8),(v+.45)/.42);
  const skull=Math.hypot(u/(frame.half*1.35),(v+.35)/1.65);
  const sides=Math.exp(-(((Math.abs(u)-frame.half*1.2)/.45)**2))*(1-step(.6,3.4,v))*(v>-.6?1:0);
  if(oval<1||onFeature(px+frame.x,py+frame.y)){sure[i]=2;importance[i]=4;}
  else if(forehead<1)importance[i]=2;
  const crown=(1-step(.85,1.25,skull))*(1-step(-1.05,-.55,v)*(1-step(.8,1.05,Math.abs(u)/frame.half)));
  chance[i]=sure[i]?0:Math.max(crown*(forehead<1?.35:.9),sides*.62);
  // Hair grows from here. Anything of the same color that is not connected to it belongs to something else.
  if(!sure[i]&&skull<1.12&&(v<-.9||Math.abs(u)>frame.half*.85)&&v<.9)seed[i]=1;
  if(skull>2.6&&v<0)sure[i]=2;
 }
 return {chance,sure,importance,seed};
}

/** Drops the regions that are not connected to the head. */
function keepAttached(inside:Uint8Array,seed:Uint8Array,width:number){
 const kept=new Uint8Array(inside.length),queue=new Int32Array(inside.length);
 let head=0,tail=0;
 const visit=(i:number)=>{if(inside[i]&&!kept[i]){kept[i]=1;queue[tail++]=i;}};
 for(let i=0;i<seed.length;i++)if(seed[i])visit(i);
 while(head<tail){
  const i=queue[head++],x=i%width;
  if(x>0)visit(i-1);
  if(x+1<width)visit(i+1);
  if(i>=width)visit(i-width);
  if(i+width<inside.length)visit(i+width);
 }
 return kept;
}

/**
 * Selects hair without a trained model. The face says where hair can be and what skin looks like there,
 * then color and texture learned from around the head decide each cell, in a few rounds.
 */
export const findHair:HairSelector=async({face,width,height,read,cancelled})=>{
 const frame=frameOf(face,width,height);
 if(!frame)return;
 const box=areaOf(frame,width,height),ratio=Math.min(1,edge/Math.max(box.width*width,box.height*height));
 const cols=Math.max(1,Math.round(box.width*width*ratio)),rows=Math.max(1,Math.round(box.height*height*ratio));
 const raster:Raster={width:cols,height:rows,pixels:read(box,cols,rows)},count=cols*rows;
 const features=colorFeatures(raster),colors=palette(raster,features),links=neighborLinks(features,cols,rows),texture=bumps(raster);
 const {chance,sure,importance,seed}=placeOf(face,frame,raster,box,width,height);
 await pause();
 if(cancelled())return;
 const weight=Float32Array.from(chance),belief=new Float32Array(count),evidence=new Float32Array(count);
 let typical=new Float32Array(0);
 for(let round=0;round<4;round++){
  typical=colorEvidence(colors,weight,importance);
  const strands=textureEvidence(texture,weight,importance);
  for(let i=0;i<count;i++)evidence[i]=sure[i]===2?-9:typical[colors.color[i]]*1.2+strands[texture[i]]*.8+chance[i]*3-1.7;
  relax(belief,evidence,links,cols,8);
  // Places far from the head only teach what hair looks like once something there is clearly hair.
  for(let i=0;i<count;i++)weight[i]=Math.max(0,belief[i])**1.5*(.25+.75*Math.min(1,chance[i]*2));
  await pause();
  if(cancelled())return;
 }
 const inside=keepAttached(Uint8Array.from(belief,value=>value>0?1:0),seed,cols);
 cleanRegions(inside,Uint8Array.from(sure,value=>value===2?1:0),cols,.04);
 let area=0,fit=0;
 for(let i=0;i<count;i++)if(inside[i]){area++;fit+=typical[colors.color[i]];}
 // Shaved heads, hats and hair that blends into the background leave nothing worth selecting.
 const head=(frame.unit*ratio)**2;
 if(area<head*.35||fit/area<.35||blurredEdge(inside,features,sure,cols)>.55)return;
 return {box,cols,rows,alpha:soften(inside,belief,cols,rows)};
};

/** Share of the outline that no change of color explains. High when a plain wall was taken for hair. */
export function blurredEdge(inside:Uint8Array,features:Float32Array,sure:Uint8Array,cols:number){
 let edges=0,weak=0;
 for(let i=cols+1;i<inside.length-cols-1;i++)for(let axis=0;axis<2;axis++){
  const stride=axis?cols:1;
  if(!axis&&(i+1)%cols===0)continue;
  if(inside[i]===inside[i+stride]||sure[i]===2&&sure[i+stride]===2)continue;
  edges++;
  // One cell further on each side, clamped within the same row or column.
  const from=!axis&&i%cols===0?i:i-stride;
  const to=i+2*stride>=inside.length||(!axis&&(i+2)%cols===0)?i+stride:i+2*stride;
  if(squaredDistance(features,from,to)<.0025)weak++;
 }
 return edges?weak/edges:1;
}

/** Follows how sure each cell is near the edge, so loose strands are taken partly. */
function soften(inside:Uint8Array,belief:Float32Array,cols:number,rows:number){
 const hard=Float32Array.from(inside,(value,i)=>value*(.55+.45*step(0,.55,belief[i])));
 const output=new Uint8Array(hard.length);
 for(let y=0,i=0;y<rows;y++)for(let x=0;x<cols;x++,i++){
  let sum=0,total=0;
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
   if(x+dx<0||y+dy<0||x+dx>=cols||y+dy>=rows)continue;
   const part=(dx?1:2)*(dy?1:2);
   sum+=hard[i+dy*cols+dx]*part;total+=part;
  }
  output[i]=Math.round(sum/total*255);
 }
 return output;
}

// The native model sees every head. Use only regions attached to the selected face.
export function withHairDetection(detect:(input:HairInput)=>Promise<ConfidenceMask|null>,fallback:HairSelector=findHair):HairSelector{
 return async input=>{
  if(input.cancelled())return;
  const mask=await detect(input).catch(()=>null);
  if(input.cancelled())return;
  const frame=frameOf(input.face,input.width,input.height);
  if(!mask||!frame)return fallback(input);
  const {width:cols,height:rows,confidence}=mask;
  const box={x:0,y:0,width:1,height:1};
  const {seed}=placeOf(input.face,frame,mask,box,input.width,input.height);
  const kept=keepAttached(Uint8Array.from(confidence,v=>v>=64?1:0),seed,cols);
  if(!kept.some((value,i)=>value&&confidence[i]>=128))return;
  return {box,cols,rows,alpha:confidence.map((v,i)=>kept[i]?v:0)};
 };
}
