import {ImageFormat,type SkImage} from '@shopify/react-native-skia';
import {Directory,File,Paths} from 'expo-file-system';
import {uid} from '../editor/model';
import {photoFolder} from '../library/library-codec';

export async function saveMap(image:SkImage,folderName:string,failed:string){
 let encoded;
 try{encoded=image.encodeToBytes(ImageFormat.PNG,100);}finally{image.dispose();}
 if(!encoded?.length)throw new Error(failed);
 const folder=new Directory(Paths.document,photoFolder,folderName);
 folder.create({idempotent:true,intermediates:true});
 const file=new File(folder,uid()+'.png');
 try{await file.write(encoded);}
 catch(error){discardMap(file.uri);throw error;}
 return file.uri;
}

/** Only for a map that no photo has named yet. */
export function discardMap(uri:string){
 try{const file=new File(uri);if(file.exists)file.delete();}catch{}
}
