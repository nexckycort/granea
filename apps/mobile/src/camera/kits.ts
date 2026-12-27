import type {CameraId} from './analog-camera';
import {loadFilm,type Stock} from './film';

export const kits=[
 {name:'Retrato',profile:'field',film:'Piel 400'},
 {name:'Paisaje',profile:'wide',film:'Guacamaya 50'},
 {name:'Nocturna',profile:'disposable',film:'Neón 800'},
 {name:'Calle',profile:'silver',film:'Carbón 400'},
] as const satisfies readonly {name:string;profile:CameraId;film:Stock}[];

/** A kit pairs a camera and a freshly loaded film. Framing overrides and capture settings stay with the photographer. */
export function loadKit({profile,film}:typeof kits[number]){
 return {profile,...loadFilm(film),grain:undefined};
}
