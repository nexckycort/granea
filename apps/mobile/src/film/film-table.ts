import {stockOf,type FilmId,type FilmStock} from './stocks';

/**
 * Edge of the 3D table. It has the layout of `CubeLut`: red first, then green, and blue slices one below the other.
 * A table of 33 takes more than twice as long to build and is only .15 levels closer to the film on average.
 */
export const filmTableEdge=25;

// The looks were made on Display P3 values, and Granea renders sRGB. Both have the same transfer curve.
const toP3=[.8224621,.1775379,0,.0331942,.9668058,0,.0170826,.0723974,.91052] as const;
const fromP3=[1.2249401,-.2249401,0,-.0420569,1.0420569,0,-.0196376,-.0786361,1.0982737] as const;

const decode=(v:number)=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
const encode=(v:number)=>v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055;
const clamp=(v:number)=>v<0?0:v>1?1:v;

// Square roots spread the encoding table over the shadows, where the curve is steep.
const steps=8192;
const encoded=Float32Array.from({length:steps+1},(_,i)=>encode((i/steps)**2));
const decoded=Float32Array.from({length:steps+1},(_,i)=>decode(i/steps));

/** Monotone cubic curve through the points, with PCHIP slopes. It never overshoots, unlike a common spline. */
function monotone(points:readonly (readonly [x:number,y:number])[]){
 const xs=points.map(([x])=>x),ys=points.map(([,y])=>y),last=points.length-1;
 const widths=xs.slice(1).map((x,k)=>x-xs[k]!),secants=ys.slice(1).map((y,k)=>(y-ys[k]!)/widths[k]!);
 const slopes=xs.map((_,k)=>{
  if(k===0)return secants[0]!;
  if(k===last)return secants[last-1]!;
  const before=secants[k-1]!,after=secants[k]!;
  if(before*after<=0)return 0;
  const a=2*widths[k]!+widths[k-1]!,b=widths[k]!+2*widths[k-1]!;
  return (a+b)/(a/before+b/after);
 });
 return (value:number)=>{
  const x=Math.min(Math.max(value,xs[0]!),xs[last]!);
  let k=0;
  while(k<last-1&&x>xs[k+1]!)k++;
  const h=widths[k]!,t=(x-xs[k]!)/h,t2=t*t,t3=t2*t;
  return (2*t3-3*t2+1)*ys[k]!+(t3-2*t2+t)*h*slopes[k]!+(3*t2-2*t3)*ys[k+1]!+(t3-t2)*h*slopes[k+1]!;
 };
}

/** 256 steps, straight between the knots. */
function channelCurve(knots:readonly number[],values:readonly number[]){
 return Float32Array.from({length:256},(_,x)=>{
  let k=0;
  while(k<knots.length-2&&x>knots[k+1]!)k++;
  const from=knots[k]!,to=knots[k+1]!;
  return (values[k]!+(x-from)/(to-from)*(values[k+1]!-values[k]!))/255;
 });
}

/** Print contrast, development and the characteristic curve, all of one channel. Saturation can reach outside 0 to 1. */
const toneFrom=-.5,toneSpan=2,toneSteps=8192;
function toneCurve({contrast,toe,shoulder,slope}:FilmStock,push:number){
 const ceiling=1-shoulder;
 const develop=push===0?undefined:monotone([[0,0],[.25,clamp(.25-.03*push)],[.5,.5],[.75,clamp(.75+.025*push)],[1,1]]);
 const characteristic=monotone([[0,toe],[.25,Math.min(Math.max(.5-.25*slope,toe+.02),.45)],[.5,.5],
  [.78,Math.max(Math.min(.5+.28*slope,ceiling-.02),.55)],[1,ceiling]]);
 return Float32Array.from({length:toneSteps+1},(_,i)=>{
  const printed=clamp((toneFrom+i/toneSteps*toneSpan-.5)*(1+1.85*contrast)+.5);
  return clamp(characteristic(develop?develop(printed):printed));
 });
}

const defaultKnots=[0,64,128,192,255];
const identity=[1,0,0,0,1,0,0,0,1];

/** The curves of a film are ready before any color goes through, so each color costs a few reads. */
export function filmDeveloper(id:FilmId,push=0){
 const film:FilmStock=stockOf(id);
 const curves=film.curves.map(values=>channelCurve(film.knots??defaultKnots,values));
 const reds=curves[0]!,greens=curves[1]??reds,blues=curves[2]??reds;
 const tones=toneCurve(film,push);
 const [a,b,c,d=0,e=0,f=0,g=0,h=0,i=0]=(film.mixer??identity) as [number,number,number,...number[]];
 const saturation=1+(film.saturation??0),unit=toneSteps/toneSpan;
 /** The grey that a black and white film gives to an amount of light. */
 function grey(light:number){
  const position=Math.sqrt(light<=0?0:light>=1?1:light)*steps,index=position|0,start=encoded[index]!;
  const value=start+((encoded[index+1]??start)-start)*(position-index);
  return tones[(reds[value*255|0]!-toneFrom)*unit+.5|0]!;
 }
 /**
  * Develops a list of encoded Display P3 colors in place, for color films. It is one flat loop because Hermes interprets
  * it, and every function call inside would show as a pause when a film is chosen.
  */
 function develop(rgb:Float32Array){
  const last=toneSteps;
  for(let at=0;at<rgb.length;at+=3){
   let r=rgb[at]!,s=rgb[at+1]!,t=rgb[at+2]!;
   const p=a*r+b*s+c*t,q=d*r+e*s+f*t,u=g*r+h*s+i*t;
   r=reds[p<=0?0:p>=1?255:p*255|0]!;
   s=greens[q<=0?0:q>=1?255:q*255|0]!;
   t=blues[u<=0?0:u>=1?255:u*255|0]!;
   const luminance=.2126*r+.7152*s+.0722*t;
   const x=(luminance+(r-luminance)*saturation-toneFrom)*unit+.5|0;
   const y=(luminance+(s-luminance)*saturation-toneFrom)*unit+.5|0;
   const z=(luminance+(t-luminance)*saturation-toneFrom)*unit+.5|0;
   rgb[at]=tones[x<0?0:x>last?last:x]!;
   rgb[at+1]=tones[y<0?0:y>last?last:y]!;
   rgb[at+2]=tones[z<0?0:z>last?last:z]!;
  }
 }
 return {grey,weights:[a,b,c] as const,develop};
}

/** The whole look as sRGB pixels, `edge` wide and `edge` squared tall. */
export function filmTable(id:FilmId,push=0,edge=filmTableEdge){
 const mono=stockOf(id).kind==='mono';
 const {develop,grey,weights}=filmDeveloper(id,push);
 const levels=Float32Array.from({length:edge},(_,i)=>decode(i/(edge-1)));
 const pixels=new Uint8Array(edge**3*4).fill(255);
 const [rr,rg,rb,gr,gg,gb,br,bg,bb]=toP3,[RR,RG,RB,GR,GG,GB,BR,BG,BB]=fromP3;
 if(mono){
  // The weights of the film for sRGB light.
  const [a,b,c]=weights,red=a*rr+b*gr+c*br,green=a*rg+b*gg+c*bg,blue=a*rb+b*gb+c*bb;
  for(let k=0,at=0;k<edge;k++)for(let j=0;j<edge;j++)for(let i=0;i<edge;i++,at+=4)
   pixels[at]=pixels[at+1]=pixels[at+2]=grey(red*levels[i]!+green*levels[j]!+blue*levels[k]!)*255+.5;
  return pixels;
 }
 const row=new Float32Array(edge*3);
 let at=0;
 for(let k=0;k<edge;k++)for(let j=0;j<edge;j++){
  const blue=levels[k]!,green=levels[j]!;
  const restR=rg*green+rb*blue,restG=gg*green+gb*blue,restB=bg*green+bb*blue;
  for(let i=0,to=0;i<edge;i++,to+=3){
   const red=levels[i]!;
   // The sum of a row can pass 1 by a rounding error, and past the end of the table is nothing.
   row[to]=encoded[Math.sqrt(Math.min(1,rr*red+restR))*steps+.5|0]!;
   row[to+1]=encoded[Math.sqrt(Math.min(1,gr*red+restG))*steps+.5|0]!;
   row[to+2]=encoded[Math.sqrt(Math.min(1,br*red+restB))*steps+.5|0]!;
  }
  develop(row);
  for(let to=0;to<row.length;to+=3,at+=4){
   const p=decoded[row[to]!*steps+.5|0]!,q=decoded[row[to+1]!*steps+.5|0]!,s=decoded[row[to+2]!*steps+.5|0]!;
   const x=RR*p+RG*q+RB*s,y=GR*p+GG*q+GB*s,z=BR*p+BG*q+BB*s;
   pixels[at]=x<=0?0:x>=1?255:encoded[Math.sqrt(x)*steps+.5|0]!*255+.5;
   pixels[at+1]=y<=0?0:y>=1?255:encoded[Math.sqrt(y)*steps+.5|0]!*255+.5;
   pixels[at+2]=z<=0?0:z>=1?255:encoded[Math.sqrt(z)*steps+.5|0]!*255+.5;
  }
 }
 return pixels;
}
