import {ClipOp,FilterMode,MipmapMode,Skia,type SkCanvas,type SkTypeface,type SkImage} from '@shopify/react-native-skia';
import {months,dimensions,windowBox,type Board,type Print} from './composition';
import {lettering} from './lettering';
import {crop} from './layout';

export function drawPrint(canvas:SkCanvas,item:Print,image?:SkImage|null,face?:SkTypeface){
 const {width:w,height:h,frame:f,photo}=item;
 const m=Math.min(w,h);
 const paint=Skia.Paint();
 function rect(x:number,y:number,width:number,height:number,color:string){
  paint.setColor(Skia.Color(color));
  canvas.drawRect(Skia.XYWHRect(x,y,width,height),paint);
 }
 canvas.save();
 try{
  paint.setAntiAlias(true);
  if(item.text&&item.serif){
   if(face)lettering(canvas,face,item.text,w,h,item.text!=='2026');
   return;
  }
  if(item.text){
   const font=Skia.Font(face);
   try{
    font.setSize(h*.72);
    font.setSize(h*.72*Math.min(1,w/Math.max(1,font.measureText(item.text).width)));
    paint.setColor(Skia.Color('#211e1a'));
    canvas.drawText(item.text,(w-font.measureText(item.text).width)/2,h*.75,paint,font);
   }finally{font.dispose();}
   return;
  }
  if(item.month!==undefined&&f)rect(m*.009,m*.014,w,h,'#442d1917');
  if(f){
   const color=f===10?'#191817':f===11?'#402619':f===6?'#f3e2bd':f===8?'#d6bf99':'#fffefa';
   if(f===9||f===8){
    const path=Skia.PathBuilder.Make();
    try{
     path.moveTo(0,0);
     for(let j=0;j<4;j++)for(let i=1;i<=65;i++){
      const u=i/65,d=m*(f===8?.026:.013)*Math.abs(Math.sin(i*317+j));
      path.lineTo([u*w,w-d,(1-u)*w,d][j],[d,u*h,h-d,(1-u)*h][j]);
     }
     path.close();const shape=path.detach();try{canvas.clipPath(shape,ClipOp.Intersect,true);}finally{shape.dispose();}
    }finally{path.dispose();}
   }
   rect(0,0,w,h,color);
   if(f===7||f===8||item.month!==undefined)for(let i=0;i<(item.month===undefined?500:100);i++){
    const x=(i*.61803%1)*w,y=(i*.37371%1)*h;
    rect(x,y,m*.012,m*.004,i%2?'#68442125':'#c8ad822e');
   }
   if(f===11)for(let i=0;i<12;i++)for(const y of [.025,.935])rect((i+.23)*w/12,y*h,w*.044,h*.04,'#edcf96');
  }
  const box=windowBox(item);
  if(item.month!==undefined){
   canvas.save();canvas.translate(0,box.y+box.height);
   if(face)lettering(canvas,face,months[item.month].toUpperCase(),w,h-box.y-box.height,false);canvas.restore();
  }
  if(f===12){
   const path=Skia.PathBuilder.Make();
   try{path.addCircle(w/2,h/2,box.width/2);const shape=path.detach();try{canvas.clipPath(shape,ClipOp.Intersect,true);}finally{shape.dispose();}}finally{path.dispose();}
  }else canvas.clipRect(box,ClipOp.Intersect,false);
  if(image&&photo){
   const iw=image.width(),ih=image.height();
   paint.setColor(Skia.Color('white'));
   canvas.drawImageRectOptions(image,Skia.XYWHRect(0,0,iw,ih),crop(box,iw,ih,photo),FilterMode.Linear,MipmapMode.None,paint);
  }else rect(0,0,w,h,'#aaa59e');
 }finally{paint.dispose();canvas.restore();}
}

/** Draws every page of a board side by side. One canvas per board keeps a screen full of small previews light. */
export function drawBoard(canvas:SkCanvas,board:Board,image:(index:number)=>SkImage|null,face?:SkTypeface){
 const [w,h]=dimensions[board.ratio];
 canvas.save();
 try{
  canvas.clipRect(Skia.XYWHRect(0,0,w*board.pages,h),ClipOp.Intersect,true);
  for(const [index,item] of board.items.entries()){
   canvas.save();
   try{
    canvas.translate(item.x,item.y);
    canvas.rotate(item.angle,item.width/2,item.height/2);
    drawPrint(canvas,item,image(index),face);
   }finally{canvas.restore();}
  }
 }finally{canvas.restore();}
}
