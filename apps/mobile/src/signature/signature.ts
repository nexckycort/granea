import {photoArea} from '../frames/film-geometry';

export const ivory='#FFF5E2';
export const charcoal='#171613';
export const amber='#FFAD36';
export const opacity=.85;
export const art={width:1073,height:340,x:34.2,y:246.2,dotX:1014.4,dotY:-21,radius:21};

/** `share` is the part of the output that the photo takes when film surrounds it. The signature stays on the photo. */
export function signatureBox(outputWidth:number,outputHeight:number,share=1){
 const {x,y,width,height}=photoArea(share,outputWidth,outputHeight);
 const scale=Math.min(width*.12/art.width,height*.92/art.height);
 const w=art.width*scale,h=art.height*scale;
 return {x:x+width*.96-w,y:y+height*.96-h,width:w,height:h,scale};
}

function linear(value:number){
 const v=value/255;
 return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
}
function luminance(r:number,g:number,b:number){
 return .2126*linear(r)+.7152*linear(g)+.0722*linear(b);
}
const threshold=Math.sqrt((luminance(255,245,226)+.05)*(luminance(23,22,19)+.05))-.05;

// Sample the lettering area after all edits, rather than the whole photo.
export function signatureInk(pixels:Uint8Array,width:number,height:number,share=1){
 const box=signatureBox(width,height,share);
 let light=0;
 for(let row=0;row<4;row++){
  const y=Math.floor(box.y+box.height*(.22+row*.14));
  for(let column=0;column<16;column++){
   const x=Math.floor(box.x+box.width*(column+.5)/16);
   const offset=(y*width+x)*4;
   light+=luminance(pixels[offset],pixels[offset+1],pixels[offset+2]);
  }
 }
 return light/64>threshold?charcoal:ivory;
}
