import {ImageFormat} from '@shopify/react-native-skia';
import {File,Paths} from 'expo-file-system';
import {uid,type Photo} from '../editor/model';
import {decodeFile} from '../render/decode-file';
import type {Operation} from './model';
import {createRenderer,renderCopy} from './raster';

const decode=(uri:string)=>decodeFile(new File(uri),'No se pudo abrir la foto para retocarla.');
export async function openPhoto(uri:string){
 const image=await decode(uri);
 try{return createRenderer(image);}finally{image.dispose();}
}

/**
 * Writes the retouched photo to a new cache file and never opens the original for writing. The
 * `granea-` prefix lets the library remove copies that were not kept. Resolves to nothing if cancelled.
 */
export async function writeCopy(photo:Pick<Photo,'uri'>,operations:Operation[],cancelled:()=>boolean){
 const png=/\.png$/i.test(photo.uri);
 const bytes=await renderCopy(await decode(photo.uri),operations,png?ImageFormat.PNG:ImageFormat.JPEG,cancelled);
 if(!bytes?.length||cancelled())return;
 const file=new File(Paths.cache,'granea-retouch-'+uid()+(png?'.png':'.jpg'));
 file.create({overwrite:true});
 await file.write(bytes);
 return file.uri;
}
