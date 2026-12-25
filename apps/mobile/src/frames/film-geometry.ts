/**
 * Sizes of real film in millimetres. docs/film-frames.md names the source of each number.
 * `along` follows the length of the film and `across` its width.
 */
export const filmKinds=['film-135','film-120','film-4x5'] as const;
export type FilmKind=typeof filmKinds[number];
export const filmKind=(type:string)=>filmKinds.find(kind=>kind===type);

/** KS-1870 perforations. `margin` separates them from the edge of the film. */
export const perforation={along:1.981,across:2.794,corner:.51,pitch:4.75,margin:2.01};

/** `width` is the film and `image` the photo, both measured across. */
export const films:Record<FilmKind,{width:number;image:number}>={
 'film-135':{width:34.975,image:24},
 'film-120':{width:61.5,image:56},
 'film-4x5':{width:100,image:95},
};

/** Images on each film, as along and across. Other crops keep the size across and change the length. */
export const gates={
 '35 mm':{film:'film-135',along:36,across:24},
 '65:24':{film:'film-135',along:65,across:24},
 '6×4,5':{film:'film-120',along:42,across:56},
 '6×6':{film:'film-120',along:56,across:56},
 '6×7':{film:'film-120',along:67,across:56},
 '6×9':{film:'film-120',along:84,across:56},
 '4×5':{film:'film-4x5',along:120,across:95},
} as const satisfies Record<string,{film:FilmKind;along:number;across:number}>;

/** Perforations between the start of one frame and the next: eight for 36 mm and fourteen for 65 mm. */
export const perforationsPerFrame=(along:number)=>Math.ceil(along/perforation.pitch);

const {'6×4,5':half,'6×7':seven,'6×9':nine}=gates;
/**
 * A 6×4.5 camera lays its long side across the film, and every other one along it. Crops between the 6×7 and 6×9
 * shapes count as 6×4.5. Both limits are ratios of the long side to the short one.
 */
export const sidewaysRange=[
 Math.sqrt(seven.along/seven.across*(half.across/half.along)),
 Math.sqrt(nine.along/nine.across*(half.across/half.along)),
] as const;

/**
 * Notches of a sheet, from its corner: position across, width and depth. Wide and narrow ones take turns and spell the
 * Morse signal that starts a message. No code in the public lists named in docs/film-frames.md has this order.
 */
export const notches=[
 {at:8,width:4,depth:1.5},
 {at:12.6,width:1.5,depth:1.5},
 {at:17.2,width:4,depth:1.5},
 {at:21.8,width:1.5,depth:1.5},
 {at:26.4,width:4,depth:1.5},
] as const;
export const sheetCorner=1.6;

/** Part of each side of the output that the photo takes. The rest is film. */
export const photoShare=(film:FilmKind)=>films[film].image/films[film].width;

/** The film behind a photo of this size. `turned` film runs from top to bottom. */
export function filmLayout(film:FilmKind,width:number,height:number){
 const ratio=Math.max(width,height)/Math.min(width,height);
 const sideways=film==='film-120'&&ratio>sidewaysRange[0]&&ratio<sidewaysRange[1];
 const turned=(height>width)!==sideways;
 const [along,across]=turned?[height,width]:[width,height];
 const {width:filmWidth,image}=films[film];
 const length=along/across*filmWidth;
 return {turned,length,width:filmWidth,image:{along:length*photoShare(film),across:image}};
}

type Layer={type:string;enabled:boolean;intensity:number};
/** The film on top of an edit takes its place in the output, so everything placed on the photo must follow it. */
export const filmShare=(layers:readonly Layer[]|undefined)=>(layers??[]).reduce((share,layer)=>{
 const film=layer.enabled&&layer.intensity!==0?filmKind(layer.type):undefined;
 return film?share*photoShare(film):share;
},1);

/** Where the photo is in the output. */
export function photoArea(share:number,width:number,height:number){
 return {x:width*(1-share)/2,y:height*(1-share)/2,width:width*share,height:height*share};
}

/** The edit without film, for tools that place something on the photo by touch. */
export function withoutFilm<T extends {layers?:Layer[]}>(edit:T):T{
 return edit.layers?.some(layer=>filmKind(layer.type))?{...edit,layers:edit.layers.filter(layer=>!filmKind(layer.type))}:edit;
}

/** Puts the same film around another version of the edit, so a comparison lines up. */
export function sameFilm<E extends {layers?:Layer[]}>(edit:E,shown:E):E{
 const layers=shown.layers?.filter(layer=>filmKind(layer.type));
 return layers?.length?{...edit,layers:[...edit.layers??[],...layers]}:edit;
}

/** New effects change the photo and leave the film around it clean, so they go below it. */
export function addBelowFilm<L extends Layer>(layers:readonly L[],layer:L):L[]{
 const index=layers.findIndex(item=>filmKind(item.type));
 return index<0?[...layers,layer]:[...layers.slice(0,index),layer,...layers.slice(index)];
}
