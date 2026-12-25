import {AlphaType,ColorType,Skia} from '@shopify/react-native-skia';
import {copyTile} from '../export/export-plan';
import {amber,art,opacity,signatureBox,signatureInk} from './signature';
import {wordmark} from './wordmark';

// Work on a small crop of the assembled output so the signature can cross tile boundaries.
export function drawSignature(rgba:Uint8Array,w:number,h:number,share=1){
 const box=signatureBox(w,h,share);
 const x=Math.floor(box.x),y=Math.floor(box.y);
 const width=Math.ceil(box.x+box.width)-x,height=Math.ceil(box.y+box.height)-y;
 const info={width,height,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Premul};
 const region=new Uint8Array(width*height*4);
 for(let row=0;row<height;row++){
  const start=((row+y)*w+x)*4;
  region.set(rgba.subarray(start,start+width*4),row*width*4);
 }
 const resources:{dispose():void}[]=[];
 function own<T extends {dispose():void}>(item:T|null){
  if(!item)throw new Error('No se pudo dibujar la firma.');
  resources.push(item);
  return item;
 }
 try{
  const surface=own(Skia.Surface.Make(width,height));
  const canvas=surface.getCanvas();
  const data=own(Skia.Data.fromBytes(region));
  const photo=own(Skia.Image.MakeImage(info,data,width*4));
  canvas.drawImage(photo,0,0);
  canvas.translate(box.x-x,box.y-y);
  canvas.scale(box.scale,box.scale);
  canvas.translate(art.x,art.y);
  const paint=own(Skia.Paint());
  paint.setAntiAlias(true);
  paint.setColor(Skia.Color(signatureInk(rgba,w,h,share)));
  paint.setAlphaf(opacity);
  canvas.drawPath(own(Skia.Path.MakeFromSVGString(wordmark)),paint);
  paint.setColor(Skia.Color(amber));
  paint.setAlphaf(opacity);
  canvas.drawCircle(art.dotX,art.dotY,art.radius,paint);
  surface.flush();
  const pixels=canvas.readPixels(0,0,info);
  if(!(pixels instanceof Uint8Array))throw new Error('No se pudo dibujar la firma.');
  copyTile(rgba,w,{x,y,width,height},pixels);
 }finally{for(const item of resources.reverse())item.dispose();}
}
