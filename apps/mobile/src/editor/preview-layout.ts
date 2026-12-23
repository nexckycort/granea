export const barHeight=52;
export const compareHeight=54;

/** Every panel has the same height, so the photo keeps its size while the user moves between them. */
export function panelHeight(screen:number){
 return Math.round(Math.min(340,Math.max(284,screen*.42)));
}

/** Preset thumbnails grow into the room that a tall panel leaves. */
export function presetSize(panel:number){return panel>=325?92:64;}

/** The largest size a photo of this ratio has inside a box. */
export function fit({w,h}:{w:number;h:number},ratio:number){
 const width=Math.max(1,Math.min(w,h*ratio));
 return {width,height:width/ratio};
}

/** The space left for the photo. */
export function previewBox(size:{width:number;height:number},nav:number,panel:number|null){
 return {w:size.width,h:Math.max(1,size.height-barHeight-nav-(panel??compareHeight))};
}
