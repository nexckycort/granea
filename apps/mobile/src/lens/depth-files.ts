import {ImageFormat} from '@shopify/react-native-skia';
import {Directory,File,Paths} from 'expo-file-system';
import {uid} from '../editor/model';
import {photoFolder} from '../library/library-codec';
import {readArea} from '../masks/mask-files';
import {depthFolder,type DepthMap} from './depth';
import {depthImage} from './depth-image';

const failed='No se pudo guardar la profundidad de la foto.';

/** Stores a map as a small PNG. Versions of a photo share it, so only the orphan sweep deletes it. */
export async function saveDepth(map:DepthMap){
 const image=depthImage(map);
 let encoded;
 try{encoded=image.encodeToBytes(ImageFormat.PNG,100);}finally{image.dispose();}
 if(!encoded?.length)throw new Error(failed);
 const folder=new Directory(Paths.document,photoFolder,depthFolder);
 folder.create({idempotent:true,intermediates:true});
 const file=new File(folder,uid()+'.png');
 try{await file.write(encoded);}
 catch(error){discardDepth(file.uri);throw error;}
 return file.uri;
}

/** Only for a map that no photo has named yet. */
export function discardDepth(uri:string){
 try{const file=new File(uri);if(file.exists)file.delete();}catch{}
}

export async function readDepth(uri:string):Promise<DepthMap>{
 try{return await readArea(uri);}
 catch{throw new Error('No se pudo leer la profundidad de la foto.');}
}
