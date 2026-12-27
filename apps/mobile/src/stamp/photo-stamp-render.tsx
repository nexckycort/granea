import {InstrumentSerif_400Regular} from '@expo-google-fonts/instrument-serif/400Regular';
import {InstrumentSerif_400Regular_Italic} from '@expo-google-fonts/instrument-serif/400Regular_Italic';
import React from 'react';
import {Skia,Text,useFont,type SkCanvas,type SkFont,type SkPaint,type SkTypeface} from '@shopify/react-native-skia';
import {Inter_400Regular} from '@expo-google-fonts/inter/400Regular';
import {photoArea} from '../frames/film-geometry';
import {assetFile} from '../lib/asset-file';
import {File} from 'expo-file-system';
import {stampPlacement,stampText,type PhotoStamp} from './photo-stamp';

const typeface=(stamp:PhotoStamp)=>stamp.font==='Serif'?InstrumentSerif_400Regular:stamp.font==='Italic'?InstrumentSerif_400Regular_Italic:Inter_400Regular;

/** The caption belongs to the photo, so it stays inside the `share` that film around it leaves. */
function placeStamp(stamp:PhotoStamp,area:ReturnType<typeof photoArea>,textWidth:number,size:number){
 const {x,y,color}=stampPlacement(stamp,area.width,area.height,textWidth,size);
 return {x:x+area.x,y:y+area.y,color};
}

export function PhotoStampRender({stamp,width,height,share=1}:{stamp:PhotoStamp;width:number;height:number;share?:number}){
 const area=photoArea(share,width,height);
 const size=Math.min(area.width,area.height)*.025;
 const font=useFont(typeface(stamp),size);
 const text=stampText(stamp);
 if(!font||!text)return null;
 const placement=placeStamp(stamp,area,font.measureText(text).width,size);
 return <Text text={text} font={font} {...placement}/>;
}

/**
 * Prepares the caption for an export of the given size. `draw` paints it in full-image coordinates, so
 * it can run once per export tile; `dispose` releases the font.
 */
export async function preparePhotoStamp(stamp:PhotoStamp,width:number,height:number,share=1){
 const text=stampText(stamp);
 if(!text)return;
 const fontFile=await assetFile(typeface(stamp));
 const data=Skia.Data.fromBytes(await new File(fontFile.uri).bytes());
 let face:SkTypeface|null=null,font:SkFont|undefined,paint:SkPaint|undefined;
 function dispose(){paint?.dispose();font?.dispose();face?.dispose();data.dispose();}
 try{
  face=Skia.Typeface.MakeFreeTypeFaceFromData(data);
  if(!face)throw new Error('No se pudo cargar la fuente del texto.');
  const area=photoArea(share,width,height);
  const size=Math.min(area.width,area.height)*.025;
  font=Skia.Font(face,size);
  paint=Skia.Paint();
  const {x,y,color}=placeStamp(stamp,area,font.measureText(text).width,size);
  paint.setColor(Skia.Color(color));
  paint.setAntiAlias(true);
  const ink=paint,type=font;
  return {draw(canvas:SkCanvas){canvas.drawText(text,x,y,ink,type);},dispose};
 }catch(error){dispose();throw error;}
}
