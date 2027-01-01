import {effective,freshEdit,type Edit} from '../editor/model';

const geometry=['crop','cropFrame','rotation','flip','straighten','perspective'] as const;
const tone=['exposure','contrast','highlights','shadows','whites','blacks','temperature','tint','vibrance','saturation'] as const;
/** Beyond this the edit is a new rendering, and the gains measured for the original no longer describe it. */
const modest=25;

const absent=(value:unknown)=>value===undefined||value===null||(Array.isArray(value)&&value.length===0);

/**
 * A gain map says how much brighter each area of a photo gets on an HDR screen. It stays valid when the photo
 * is cropped, turned or changed a little as a whole, and not when something is drawn on it, blended or changed
 * in one area. Returns the edit that moves the gain map like the photo, or null when the export has to be SDR.
 */
export function gainMapEdit(edit:Edit):Edit|null{
 const actual=effective(edit);
 if(tone.some(key=>Math.abs(actual[key])>modest))return null;
 const neutral=freshEdit();
 const ignored=new Set<string>([...geometry,...tone,'filter','intensity']);
 const rest={...actual,layers:actual.layers?.filter(layer=>layer.enabled&&layer.intensity!==0)};
 for(const [key,value] of Object.entries(rest)){
  if(ignored.has(key)||absent(value))continue;
  if(JSON.stringify(value)!==JSON.stringify(neutral[key as keyof Edit]))return null;
 }
 const {crop,cropFrame,rotation,flip,straighten,perspective}=edit;
 return {...neutral,crop,cropFrame,rotation,flip,straighten,perspective};
}

/** The map covers the whole photo, so another shape means it was read with a different orientation. */
export function sameShape(map:{width:number;height:number},photo:{width:number;height:number}){
 const ratio=map.width/map.height/(photo.width/photo.height);
 return ratio>.97&&ratio<1.03;
}
