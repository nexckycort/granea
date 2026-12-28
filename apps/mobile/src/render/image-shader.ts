import {needsMipmaps} from './texture-limit';
import {FilterMode,MipmapMode,Skia,TileMode,type SkImage} from '@shopify/react-native-skia';
import type {Own} from './resources';

/** `share` is the part of the output that shows the image, when film around it shrinks it further. */
export function imageShader(own:Own,image:SkImage,width:number,height:number,share=1){
 const x=width/image.width(),y=height/image.height();
 const matrix=own(Skia.Matrix());
 matrix.scale(x,y);
 // Strong downscales, such as 1080 px exports or GIF frames from 48 MP photos, alias without mipmaps.
 const mipmap=needsMipmaps(image,width,height,share)?MipmapMode.Linear:MipmapMode.None;
 return own(image.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,mipmap,matrix));
}
