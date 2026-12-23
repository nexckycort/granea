export const barHeight=52;
export const compareHeight=54;

/** Every panel has the same height, so the photo keeps its size while the user moves between them. */
export function panelHeight(screen:number){
 return Math.round(Math.min(340,Math.max(284,screen*.42)));
}

/** Preset thumbnails grow into the room that a tall panel leaves. */
export function presetSize(panel:number){return panel>=325?92:64;}

/** The space left for the photo. Computing it avoids drawing one frame with the size of the previous panel. */
export function previewBox(size:{width:number;height:number},nav:number,panel:number|null){
 return {w:size.width,h:Math.max(1,size.height-barHeight-nav-(panel??compareHeight))};
}
