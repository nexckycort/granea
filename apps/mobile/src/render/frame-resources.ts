import type {SkImage} from '@shopify/react-native-skia';
import type {PhotoStamp} from '../stamp/photo-stamp';
import {preparePhotoStamp} from '../stamp/photo-stamp-render';

type PreparedStamp=Awaited<ReturnType<typeof preparePhotoStamp>>;

/** Owned by one GIF. Its frames render serially and change only the motion phase. */
export class FrameResources{
 readonly images=new Map<string,SkImage>();
 private caption?:{stamp:PhotoStamp;width:number;height:number;share:number;prepared:PreparedStamp};

 async prepareStamp(stamp:PhotoStamp,width:number,height:number,share:number){
  const previous=this.caption;
  if(previous&&previous.stamp===stamp&&previous.width===width&&previous.height===height&&previous.share===share)return previous.prepared;
  const prepared=await preparePhotoStamp(stamp,width,height,share);
  previous?.prepared?.dispose();
  this.caption={stamp,width,height,share,prepared};
  return prepared;
 }

 dispose(){
  this.caption?.prepared?.dispose();
  this.caption=undefined;
  for(const image of this.images.values())image.dispose();
  this.images.clear();
 }
}
