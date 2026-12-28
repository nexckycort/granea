import {saveMap,discardMap} from '../render/map-file';
import {readArea} from '../masks/mask-files';
import {depthFolder,type DepthMap} from './depth';
import {depthImage} from './depth-image';

const failed='No se pudo guardar la profundidad de la foto.';

/** Stores a map as a small PNG. Versions of a photo share it, so only the orphan sweep deletes it. */
export async function saveDepth(map:DepthMap){
 return saveMap(depthImage(map),depthFolder,failed);
}
export {discardMap as discardDepth};

export async function readDepth(uri:string):Promise<DepthMap>{
 try{return await readArea(uri);}
 catch{throw new Error('No se pudo leer la profundidad de la foto.');}
}
