import type {Photo} from '../editor/model';

type Photos=readonly Photo[];
let current:Photos|undefined;
const listeners=new Set<(photos:Photos)=>void>();

/** The photos of the library file on disk, for work that may delete its own files only once they are safe there. */
export const savedPhotos={
 /** Undefined until this session has written the library, or read one that needs no writing. */
 current:()=>current,
 publish(photos:Photos){current=photos;for(const listener of listeners)listener(photos);},
 subscribe(listener:(photos:Photos)=>void){
  listeners.add(listener);
  return ()=>{listeners.delete(listener);};
 },
};
