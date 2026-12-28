type Size={width():number;height():number};
type Cache={getGpuCacheLimit():number;setGpuCacheLimit(bytes:number):void};

/** For what a stage reads besides photos, such as color tables and masks, and for previews drawn between tiles. */
const spare=64*2**20;

/** Strong downscales, such as 1080 px exports or GIF frames from 48 MP photos, alias without mipmaps. */
export const needsMipmaps=(image:Size,width:number,height:number,share=1)=>Math.min(width/image.width(),height/image.height())*share<.5;

/**
 * Past its limit, 256 MB by default, Skia drops every texture after each flush. A photo over about 67 MP was then
 * decoded and uploaded again for every tile. `fit` raises the limit just enough for the photos of one stage, and
 * `restore` frees them, which has to happen before the finished pixels are copied. The limit never goes below the
 * usual one, and is 0 where there is no GPU cache.
 */
export function createTextureLimit(cache:Cache){
 const usual=cache.getGpuCacheLimit();
 let current=usual;
 function set(bytes:number){
  if(!usual||bytes===current)return;
  current=bytes;
  cache.setGpuCacheLimit(bytes);
 }
 return {
  fit(images:readonly Size[],width:number,height:number,share=1){
   const bytes=images.reduce((sum,image)=>sum+image.width()*image.height()*(needsMipmaps(image,width,height,share)?16/3:4),spare);
   set(Math.max(usual,Math.ceil(bytes)));
  },
  restore(){set(usual);},
 };
}
