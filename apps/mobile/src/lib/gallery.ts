import * as MediaLibrary from 'expo-media-library';
import {Platform} from 'react-native';
import {loadGalleryAlbum,saveGalleryAlbum,type GalleryBatch} from '../library/storage';
import {PermissionError} from './permission-error';
import {albumAccess} from './permissions';
import {reportError} from './report-error';
import {createQueue} from './serial';

const albumName='Granea';
/** One photo at a time, so two saves that find no album do not create one each. */
const inAlbum=createQueue();

/**
 * Saves a file to the system gallery, which every save of the app goes through. It settles once the photo is
 * there. The album comes after, on its own, so a failure in it never loses the photo or saves it twice.
 */
export async function addToGallery(uri:string,batch?:GalleryBatch){
 const asset=await MediaLibrary.Asset.create(uri);
 try{
  if(await loadGalleryAlbum(batch))await inAlbum(()=>addToAlbum(asset));
 }catch(error){reportError('gallery-album',error);}
}

/** The album is looked up every time, because the user can delete it or take the access back at any moment. */
async function addToAlbum(asset:MediaLibrary.Asset){
 if(!await albumAccess())return;
 if(Platform.OS==='ios'){
  const album=await MediaLibrary.Album.get(albumName);
  if(album){await album.add([asset]);return;}
 }
 // On Android the album is the folder Pictures/Granea. This moves the photo there and creates the folder if needed.
 await MediaLibrary.Album.create(albumName,[asset],true);
}

/** `blocked` is on, but without the access it needs, so photos are saved outside the album. */
export type GalleryAlbumState='off'|'on'|'blocked';
export async function galleryAlbumState():Promise<GalleryAlbumState>{
 if(!await loadGalleryAlbum())return 'off';
 return await albumAccess()?'on':'blocked';
}

/** Turning it on is the only moment that asks for more access. Without it the option stays off. */
export async function setGalleryAlbum(on:boolean){
 const allowed=on&&await albumAccess(true);
 await saveGalleryAlbum(allowed);
 if(on&&!allowed)throw new PermissionError('iOS solo permite usar álbumes con acceso completo a tu fototeca. El álbum queda desactivado y tus fotos se guardan como siempre. Puedes dar el acceso en los ajustes del dispositivo.');
}
