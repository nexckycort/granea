/**
 * Remembers the thumbnails that could not be opened in this session. A frame that returns to the
 * screen then starts from the preview instead of reading the damaged file again. Rebuilt files get
 * new names, so a repaired photo is never held back. Previews are not remembered: they are the
 * last picture a frame can show, and a later frame should try them again.
 */
export function createThumbnailFailures(limit=512){
 const failed=new Set<string>();
 return {
  has:(uri:string)=>failed.has(uri),
  add(uri:string){
   if(failed.size>=limit)failed.clear();
   failed.add(uri);
  },
 };
}

/** The file a frame shows: the thumbnail, the preview once the thumbnail failed, or null when both did. */
export function thumbnailUri(photo:{thumb?:string;preview:string},failed:string|undefined,broken:(uri:string)=>boolean){
 if(failed===photo.preview)return null;
 return photo.thumb&&failed!==photo.thumb&&!broken(photo.thumb)?photo.thumb:photo.preview;
}
