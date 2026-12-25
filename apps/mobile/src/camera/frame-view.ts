/**
 * Camera frames keep the whole sensor and its orientation, and the canvas turns, mirrors and crops them. This follows
 * the same steps, so effects land where the cropped photo will have them. Positions count from the centre, from -.5 to .5.
 * `axes` leads from the frame to the photo and `turn` back. Both hold two rows of a matrix.
 */
export function frameView(width:number,height:number,degrees:number,mirrored:boolean,aspect:number){
 'worklet';
 const angle=-degrees*Math.PI/180;
 const cos=Math.round(Math.cos(angle)),sin=Math.round(Math.sin(angle)),side=mirrored?-1:1;
 const upright={width:cos===0?height:width,height:cos===0?width:height};
 const cropped=aspect>0;
 const w=cropped?Math.min(upright.width,upright.height*aspect):upright.width;
 const h=cropped?Math.min(upright.height,upright.width/aspect):upright.height;
 const fx=w/upright.width,fy=h/upright.height;
 return {
  width:w,height:h,
  axes:[side*cos/fx,-side*sin/fx,sin/fy,cos/fy],
  turn:[side*cos*fx,sin*fy,-side*sin*fx,cos*fy],
 };
}
