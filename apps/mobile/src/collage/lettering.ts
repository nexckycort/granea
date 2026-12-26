import {PaintStyle,Skia,StrokeCap,StrokeJoin,type SkCanvas} from '@shopify/react-native-skia';

export const months='ENERO FEBRERO MARZO ABRIL MAYO JUNIO JULIO AGOSTO SEPTIEMBRE OCTUBRE NOVIEMBRE DICIEMBRE'.split(' ');
// Marker strokes in a 6 × 10 box. Shared paths keep the lettering identical on both platforms.
const strokes:Record<string,string>={
 A:'M0 10L3 0L6 10M1 7L5 6.7',B:'M0 10V0C7 -1 7 4 1 5C8 4 8 10 0 10',
 C:'M6 1C-1 -3 -2 14 6 9',D:'M0 0V10C8 10 8 0 0 0',E:'M6 0L0 .3V10L6 9.7M0 5H4',
 F:'M0 10V.3L6 0M0 5H4',G:'M6 1C-1 -3 -2 14 6 9V5H3',I:'M3 0V10',
 J:'M5 0V7Q5 12 0 9',L:'M0 0V10L6 9.6',M:'M0 10V0L3 6L6 0V10',N:'M0 10V0L6 10V0',
 O:'M3 0C-1 0 -1 10 3 10C7 10 7 0 3 0',P:'M0 10V0C8 -1 8 6 0 6',
 R:'M0 10V0C8 -1 8 5 1 5L6 10',S:'M6 1C1 -2 -3 3 3 5C9 7 5 12 0 9',
 T:'M0 .3L6 0M3 0V10',U:'M0 0V7C0 11 6 11 6 7V0',V:'M0 0L3 10L6 0',
 Y:'M0 0L3 5L6 0M3 5V10',Z:'M0 0H6L0 10H6',
};
export function lettering(canvas:SkCanvas,text:string,w:number,h:number){
 const paint=Skia.Paint(),unit=Math.min(w/(text.length*10),h/15);
 paint.setAntiAlias(true);paint.setStyle(PaintStyle.Stroke);paint.setStrokeCap(StrokeCap.Round);paint.setStrokeJoin(StrokeJoin.Round);
 paint.setColor(Skia.Color('#211e1a'));paint.setStrokeWidth(1.35);
 canvas.save();
 try{
  canvas.translate((w-(text.length*9-3)*unit)/2,h/2-unit*5);
  canvas.scale(unit,unit);
  for(const [i,c] of text.split("").entries()){
   const path=Skia.Path.MakeFromSVGString(strokes[c]);
   if(!path)continue;
   canvas.save();canvas.translate(i*9,Math.sin(i*7)*.4);canvas.rotate(3+Math.sin(i*4)*4,3,5);
   canvas.drawPath(path,paint);canvas.restore();path.dispose();
  }
 }finally{canvas.restore();paint.dispose();}
}
