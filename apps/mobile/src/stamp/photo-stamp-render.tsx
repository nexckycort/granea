import {InstrumentSerif_400Regular} from '@expo-google-fonts/instrument-serif/400Regular';
import {InstrumentSerif_400Regular_Italic} from '@expo-google-fonts/instrument-serif/400Regular_Italic';
import React from 'react';
import {Skia,Text,useFont,type SkCanvas} from '@shopify/react-native-skia';
import {Inter_400Regular} from '@expo-google-fonts/inter/400Regular';
import {assetFile} from '../lib/asset-file';
import {File} from 'expo-file-system';
import {stampPlacement,stampText,type PhotoStamp} from './photo-stamp';

const typeface=(stamp:PhotoStamp)=>stamp.font==='Serif'?InstrumentSerif_400Regular:stamp.font==='Italic'?InstrumentSerif_400Regular_Italic:Inter_400Regular;

export function PhotoStampRender({stamp,width,height}:{stamp:PhotoStamp;width:number;height:number}){
 const size=Math.min(width,height)*.025;
 const font=useFont(typeface(stamp),size);
 const text=stampText(stamp);
 if(!font||!text)return null;
 const placement=stampPlacement(stamp,width,height,font.measureText(text).width,size);
 return <Text text={text} font={font} {...placement}/>;
}

/**
 * Prepares the caption for an export of the given size. `draw` paints it in full-image coordinates, so
 * it can run once per export tile; `dispose` releases the font.
 */
export async function preparePhotoStamp(stamp:PhotoStamp,width:number,height:number){
 const text=stampText(stamp);
 if(!text)return;
 const fontFile=await assetFile(typeface(stamp));
 const data=Skia.Data.fromBytes(await new File(fontFile.uri).bytes());
 const face=Skia.Typeface.MakeFreeTypeFaceFromData(data);
 if(!face){data.dispose();throw new Error('No se pudo cargar la fuente del texto.');}
 const size=Math.min(width,height)*.025;
 const font=Skia.Font(face,size);
 const paint=Skia.Paint();
 const {x,y,color}=stampPlacement(stamp,width,height,font.measureText(text).width,size);
 paint.setColor(Skia.Color(color));
 paint.setAntiAlias(true);
 return {
  draw(canvas:SkCanvas){canvas.drawText(text,x,y,paint,font);},
  dispose(){paint.dispose();font.dispose();face.dispose();data.dispose();},
 };
}
