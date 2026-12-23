type Frame={x:number;y:number;width:number;height:number};
export type Takeoff={x:number;y:number;scale:number;/** Part of the photo that its thumbnail shows. */cropX:number;cropY:number};

/** Where a photo framed at `place` has to be to cover its thumbnail at `origin`. */
export function takeoff(origin:Frame,place:Frame):Takeoff{
 const scale=Math.max(origin.width/place.width,origin.height/place.height);
 return {
  x:origin.x+origin.width/2-place.x-place.width/2,y:origin.y+origin.height/2-place.y-place.height/2,scale,
  cropX:origin.width/(place.width*scale),cropY:origin.height/(place.height*scale),
 };
}

/**
 * The photo `at` a point of the way, from 0 at the thumbnail to 1 at its place in the editor. An open panel
 * already scales and moves the photo from outside by `scale` and `y`, so both are taken out of the way here.
 */
export function flown(from:Takeoff,at:number,scale:number,y:number):Takeoff{
 'worklet';
 const rest=1-at;
 return {
  x:from.x*rest/scale,y:(from.y-y)*rest/scale,scale:from.scale*rest/scale+at,
  cropX:from.cropX*rest+at,cropY:from.cropY*rest+at,
 };
}
