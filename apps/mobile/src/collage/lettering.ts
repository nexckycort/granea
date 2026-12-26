import {Skia,type SkCanvas,type SkTypeface} from '@shopify/react-native-skia';

export function lettering(canvas:SkCanvas,face:SkTypeface,text:string,w:number,h:number,paper:boolean){
 const paint=Skia.Paint(),font=Skia.Font(face,h);
 try{
  paint.setAntiAlias(true);
  font.setSize(h*Math.min(paper?.68:.76,w*.86/Math.max(1,font.measureText(text).width)));
  const bounds=font.measureText(text);
  if(paper){
   const pad=font.getSize()*.16;
   const box=Skia.XYWHRect((w-bounds.width)/2-pad,(h-bounds.height)/2-pad,bounds.width+2*pad,bounds.height+2*pad);
   paint.setColor(Skia.Color('#eee4d0'));
   canvas.drawRect(box,paint);
  }
  paint.setColor(Skia.Color('#30251e'));
  canvas.drawText(text,(w-bounds.width)/2-bounds.x,(h-bounds.height)/2-bounds.y,paint,font);
 }finally{font.dispose();paint.dispose();}
}
