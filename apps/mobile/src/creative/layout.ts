import {cropSize,type Photo} from '../editor/model';
import type {fonts} from '../stamp/photo-stamp';

export const formats=['Automático','1:1','4:5','9:16','3:2','16:9'] as const;
export const effects=['Plano','Sombra','Contorno'] as const;
type Position={x:number;y:number;size:number;rotation:number};
export type Caption=Position&{kind:'text';text:string;ink:string;font:typeof fonts[number];effect:typeof effects[number]};
export type Sticker=Position&{kind:'sticker';photo:Photo;round:boolean};
export type Layer=Caption|Sticker;
export type Project={
 photo:Photo;pair?:Photo;format:typeof formats[number];paper:string;
 horizontal:number;vertical:number;layers:Layer[];
};
export function aspect(photo:Photo){
 const {w,h}=cropSize(photo.width,photo.height,photo.edit);
 return w/h;
}
export function fit(ratio:number,width:number,height:number,x=0,y=0){
 const w=Math.min(width,height*ratio);
 const h=Math.min(height,width/ratio);
 return {x:x+(width-w)/2,y:y+(height-h)/2,width:w,height:h};
}
export function layout(p:Project,maxWidth:number,maxHeight:number){
 const count=p.pair?2:1;
 const gutter=count===2?.02:0;
 const w=1-p.horizontal/50-gutter,h=1-p.vertical/50;
 const [a,b]=p.format.split(':').map(Number);
 const ratio=p.format==='Automático'?aspect(p.photo)*count*h/w:a/b;
 const {width,height}=fit(ratio,maxWidth,maxHeight);
 const slot=width*w/count;
 const images=(p.pair?[p.photo,p.pair]:[p.photo]).map((photo,i)=>({
  photo,box:fit(aspect(photo),slot,height*h,width*p.horizontal/100+i*(slot+gutter*width),height*p.vertical/100),
 }));
 return {width,height,images};
}
export function stickerBox(layer:Sticker,width:number,height:number){
 const edge=Math.min(width,height)*layer.size/100;
 const {width:w,height:h}=fit(layer.round?1:aspect(layer.photo),edge,edge);
 const x=(width-w)*layer.x/100,y=(height-h)*layer.y/100;
 const ratio=aspect(layer.photo);
 const imageWidth=layer.round?Math.max(w,h*ratio):w;
 const imageHeight=layer.round?Math.max(h,w/ratio):h;
 return {x,y,width:w,height:h,radius:layer.round?w/2:0,imageWidth,imageHeight};
}
export function captionBox(layer:Caption,width:number,height:number,measured:number){
 const size=Math.min(width,height)*layer.size/100;
 const scale=Math.min(1,width*.96/Math.max(1,measured));
 const x=(width-measured*scale)*layer.x/100;
 const y=(height-size)*layer.y/100+size*.78;
 return {x,y,size,scale,contrast:layer.ink==='#131210'?'#ffffff':'#131210'};
}
