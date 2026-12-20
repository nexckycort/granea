import React from 'react';
import {Skia,Text,useFont,type SkCanvas} from '@shopify/react-native-skia';
import {Inter_400Regular} from '@expo-google-fonts/inter';
import {Asset} from 'expo-asset';
import {File} from 'expo-file-system';
import {stampPlacement,stampText,type PhotoStamp} from './photoStamp';

export function PhotoStampRender({stamp,width,height}:{stamp:PhotoStamp;width:number;height:number}){
 const size=Math.min(width,height)*.025;
 const font=useFont(Inter_400Regular,size);
 const text=stampText(stamp);
 if(!font||!text)return null;
 const placement=stampPlacement(stamp,width,height,font.measureText(text).width,size);
 return <Text text={text} font={font} {...placement}/>;
}

export async function drawPhotoStamp(canvas:SkCanvas,stamp:PhotoStamp,width:number,height:number){
 const text=stampText(stamp);
 if(!text)return;
 const asset=await Asset.fromModule(Inter_400Regular).downloadAsync();
 const data=Skia.Data.fromBytes(await new File(asset.localUri??asset.uri).bytes());
 const face=Skia.Typeface.MakeFreeTypeFaceFromData(data);
 if(!face){data.dispose();throw new Error('Could not load the caption font.');}
 const size=Math.min(width,height)*.025;
 const font=Skia.Font(face,size);
 const paint=Skia.Paint();
 try{
  const {x,y,color}=stampPlacement(stamp,width,height,font.measureText(text).width,size);
  paint.setColor(Skia.Color(color));
  paint.setAntiAlias(true);
  canvas.drawText(text,x,y,paint,font);
 }finally{
  paint.dispose();font.dispose();face.dispose();data.dispose();
 }
}
