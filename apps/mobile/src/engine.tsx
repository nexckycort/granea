import React, {useMemo} from 'react';
import {Image, View, ActivityIndicator} from 'react-native';
import {Canvas, Rect, Shader, ImageShader, Skia, useImage, TileMode, FilterMode, MipmapMode, ImageFormat, processUniforms} from '@shopify/react-native-skia';
import {File,Paths} from 'expo-file-system';
import {Edit, effective, cropSize, freshEdit, bands, Photo, Settings, clamp, uid} from './model';
import {C} from './theme';

import {shaderSource,uniforms} from './shader';
let runtime:ReturnType<typeof Skia.RuntimeEffect.Make>|undefined;
function effect(){if(runtime===undefined)runtime=Skia.RuntimeEffect.Make(shaderSource);return runtime;}
export function PhotoRender({uri,edit,width,height,sourceW,sourceH}:{uri:string;edit:Edit;width:number;height:number;sourceW:number;sourceH:number}){
 const img=useImage(uri);
 const fx=effect();
 const u=useMemo(()=>uniforms(edit,width,height,sourceW,sourceH),[edit,width,height,sourceW,sourceH]);
 if(!img)return <View style={{width,height,backgroundColor:C.surface,justifyContent:'center',alignItems:'center'}}><ActivityIndicator color={C.sand}/></View>;
 if(!fx)return <Image source={{uri}} style={{width,height}} resizeMode="contain"/>;
 return <Canvas style={{width,height}}><Rect x={0} y={0} width={width} height={height}><Shader source={fx} uniforms={u}><ImageShader image={img} fit="fill" tx="clamp" ty="clamp" x={0} y={0} width={width} height={height}/></Shader></Rect></Canvas>;
}
export async function renderFile(photo:Photo,edit:Edit,settings:Settings){
 const fx=effect(); if(!fx)throw new Error('No se pudo iniciar el motor de edición.');
 const bytes=await new File(photo.uri).bytes();
 const data=Skia.Data.fromBytes(bytes);
 const img=Skia.Image.MakeImageFromEncoded(data);
 if(!img)throw new Error('Formato de imagen no compatible. Importa un JPEG o PNG.');
 const r=cropSize(img.width(),img.height(),edit);
 const max=settings.size==='Alta'?2048:settings.size==='Media'?1280:Math.max(r.w,r.h);
 const ratio=Math.min(1,max/Math.max(r.w,r.h));
 const w=Math.max(1,Math.round(r.w*ratio)),h=Math.max(1,Math.round(r.h*ratio));
 if(w*h>36_000_000)throw new Error('Imagen demasiado grande para esta versión. Selecciona resolución Alta.');
 const surface=Skia.Surface.MakeOffscreen(w,h);
 if(!surface)throw new Error('Memoria gráfica insuficiente. Usa una resolución menor.');
 const matrix=Skia.Matrix();matrix.scale(w/img.width(),h/img.height());
 const child=img.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,MipmapMode.None,matrix);
 const shader=fx.makeShaderWithChildren(processUniforms(fx,uniforms(edit,w,h,img.width(),img.height())),[child]);
 const paint=Skia.Paint();paint.setShader(shader);
 surface.getCanvas().drawRect(Skia.XYWHRect(0,0,w,h),paint);
 surface.flush();const snapshot=surface.makeImageSnapshot();
 const encoded=snapshot.encodeToBytes(settings.format==='PNG'?ImageFormat.PNG:ImageFormat.JPEG,clamp(settings.quality,1,100));
 if(!encoded?.length)throw new Error('No se pudo codificar la foto.');
 const out=new File(Paths.cache,'granea-'+uid()+(settings.format==='PNG'?'.png':'.jpg'));
 out.create({overwrite:true});out.write(encoded);return out.uri;
}
export const original=freshEdit();
