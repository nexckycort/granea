import encodeQR from 'qr';
import {decodeQR} from 'qr/decode.js';

/** Module grid including the four-module quiet zone that readers need. */
export function qrModules(text:string){
 return encodeQR(text,'raw',{ecc:text.length>700?'low':'medium',encoding:'byte',border:4,textEncoder:ascii});
}

function ascii(text:string){
 return Uint8Array.from(text,character=>character.charCodeAt(0));
}

const latin=(bytes:Uint8Array)=>{
 let text='';
 for(const byte of bytes)text+=String.fromCharCode(byte);
 return text;
};

/** SVG path of the dark modules, merging horizontal runs so a dense code draws in one call. */
export function qrPath(modules:boolean[][]){
 let path='';
 modules.forEach((row,y)=>{
  for(let x=0;x<row.length;x++){
   if(!row[x])continue;
   const start=x;
   while(row[x+1])x++;
   path+=`M${start} ${y}h${x+1-start}v1h${start-x-1}z`;
  }
 });
 return path;
}

/** Returns the text of the first QR code in the image, or undefined when none can be read. */
export function readQr(image:{data:Uint8Array;width:number;height:number},format:'RGBA'|'I420',timeLimit:number){
 try{return decodeQR(image,{format,timeLimit,textDecoder:latin});}
 catch{return;}
}

/** Copies the centered square of a luminance plane, dropping row padding. Runs on the camera thread. */
export function centerLuma(plane:ArrayBuffer,bytesPerRow:number,width:number,height:number){
 'worklet';
 const side=Math.min(width,height)&~1;
 const left=(width-side)>>1,top=(height-side)>>1;
 const source=new Uint8Array(plane);
 const data=new Uint8Array(side*side);
 for(let row=0;row<side;row++){
  const start=(top+row)*bytesPerRow+left;
  data.set(source.subarray(start,start+side),row*side);
 }
 return {data:data.buffer,side};
}
