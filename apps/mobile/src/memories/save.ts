import {FilterMode,ImageFormat,MipmapMode,Skia} from '@shopify/react-native-skia';
import {File,Paths} from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import {uid,type Photo} from '../editor/model';
import {renderFile} from '../render/engine';
import {C} from '../theme/theme';
import {layout,pageHeight,type Template} from './groups';

export function background(template:Template){
 return template==='Historia'?C.paper:C.black;
}

export async function saveMemory(photos:Photo[],template:Template,progress:(done:number)=>void){
 const permission=await MediaLibrary.requestPermissionsAsync(true,['photo']);
 if(!permission.granted)return false;
 const surface=Skia.Surface.Make(1080,pageHeight(template));
 if(!surface)throw new Error('No se pudo crear el collage.');
 try{
  const canvas=surface.getCanvas();
  canvas.clear(Skia.Color(background(template)));
  let done=0;
  // Render sequentially to keep only one decoded original in memory.
  for(const {photo,x,y,width,height} of layout(photos,template)){
   const uri=await renderFile(photo,photo.edit,{format:'PNG',quality:100,size:'Original',info:false,haptics:false},undefined,Math.ceil(Math.max(width,height)));
   const file=new File(uri);
   try{
    const data=Skia.Data.fromBytes(await file.bytes());
    try{
     const image=Skia.Image.MakeImageFromEncoded(data);
     if(!image)throw new Error('No se pudo crear el collage.');
     try{
      canvas.drawImageRectOptions(image,Skia.XYWHRect(0,0,image.width(),image.height()),Skia.XYWHRect(x,y,width,height),FilterMode.Linear,MipmapMode.None);
      surface.flush();
     }finally{image.dispose();}
    }finally{data.dispose();}
   }finally{if(file.exists)file.delete();}
   progress(++done);
  }
  const file=new File(Paths.cache,'granea-'+uid()+'.jpg');
  const snapshot=surface.makeImageSnapshot();
  try{
   file.create();
   await file.write(snapshot.encodeToBytes(ImageFormat.JPEG,95));
   await MediaLibrary.Asset.create(file.uri);
   return true;
  }finally{snapshot.dispose();if(file.exists)file.delete();}
 }finally{surface.dispose();}
}
