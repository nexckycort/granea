import {ImageManipulator,type ImageManipulatorContext} from 'expo-image-manipulator';

/** Reduced while decoding, because the pixels of a 108 MP photo take over 400 MB. The square holds for any EXIF rotation. */
export const decodeWithin=(uri:string,edge?:number)=>ImageManipulator.manipulate(uri,edge?{maxWidth:edge,maxHeight:edge}:undefined);

/** iOS decodes the whole photo when ImageIO cannot reduce it, so the result is checked and resized if needed. */
export async function renderWithin(context:ImageManipulatorContext,edge=Infinity){
 const image=await context.renderAsync();
 const {width,height}=image;
 if(Math.max(width,height)<=edge)return image;
 image.release();
 context.resize(width>=height?{width:edge}:{height:edge});
 return context.renderAsync();
}
