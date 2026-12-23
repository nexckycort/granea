import {Skia,type SkCanvas,type SkTypeface} from '@shopify/react-native-skia';
import type {PageLayout,PageText} from './year-layout';

export type Faces=Record<PageText['font'],SkTypeface>;

/** Paper, film edge and words of a page. The preview and the export share it, and add the photos on top. */
export function paintPage(canvas:SkCanvas,{height,background,shapes,texts}:PageLayout,width:number,faces:Faces){
 const paint=Skia.Paint();
 try{
  paint.setAntiAlias(true);
  paint.setColor(Skia.Color(background));
  canvas.drawRect(Skia.XYWHRect(0,0,width,height),paint);
  for(const {x,y,width:w,height:h,color,radius} of shapes){
   paint.setColor(Skia.Color(color));
   canvas.drawRRect(Skia.RRectXY(Skia.XYWHRect(x,y,w,h),radius,radius),paint);
  }
  for(const item of texts)drawText(canvas,item,faces,paint);
 }finally{paint.dispose();}
}

function drawText(canvas:SkCanvas,{text,x,y,size,font:face,color,align,maxWidth}:PageText,faces:Faces,paint:ReturnType<typeof Skia.Paint>){
 const font=Skia.Font(faces[face],size);
 try{
  const natural=font.measureText(text).width;
  if(natural>maxWidth)font.setSize(size*maxWidth/natural);
  const width=Math.min(natural,maxWidth);
  paint.setColor(Skia.Color(color));
  canvas.drawText(text,align==='left'?x:align==='right'?x-width:x-width/2,y,paint,font);
 }finally{font.dispose();}
}
