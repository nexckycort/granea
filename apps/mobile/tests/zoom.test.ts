import {expect,test} from 'bun:test';
import {bounds,landing,pan,pinch,settled,toggled,unzoomed} from '../src/editor/zoom';

const frame={width:300,height:400};
/** The point of the photo, from its center and in unzoomed points, that sits at a place of the frame. */
const under=(zoom:{scale:number;x:number;y:number},x:number,y:number)=>[(x-zoom.x)/zoom.scale,(y-zoom.y)/zoom.scale];

test('a pinch keeps the photo under the fingers while they open and move',()=>{
 const zoom=pinch(unzoomed,2,{x:60,y:-80},{x:75,y:-60});
 expect(zoom.scale).toBe(2);
 expect(under(zoom,75,-60)).toEqual([60,-80]);
});

test('a pinch past a limit resists, and letting go returns to the limit inside the frame',()=>{
 const small=pinch(unzoomed,.1,{x:0,y:0},{x:0,y:0});
 expect(small.scale).toBeGreaterThan(.6);
 expect(settled(small,frame)).toEqual(unzoomed);
 const large=pinch(unzoomed,40,{x:0,y:0},{x:0,y:0});
 expect(large.scale).toBeLessThan(6.5);
 expect(settled(large,frame).scale).toBe(5);
});

test('a double tap enlarges the touched point and a second one shows the whole photo',()=>{
 const near=toggled(unzoomed,frame,{x:40,y:50});
 expect(under(near,40,50)).toEqual([40,50]);
 expect(toggled(near,frame,{x:40,y:50})).toEqual(unzoomed);
 // Near a corner the photo must still fill the frame.
 const corner=toggled(unzoomed,frame,{x:150,y:200});
 const limit=bounds(corner.scale,frame);
 expect(Math.abs(corner.x)).toBeLessThanOrEqual(limit.x);
 expect(Math.abs(corner.y)).toBeLessThanOrEqual(limit.y);
});

test('a drag past the edge resists, and a fast release never lands outside the photo',()=>{
 const zoom={scale:2,x:0,y:0};
 const dragged=pan(zoom,2000,0,frame);
 expect(dragged.x).toBeGreaterThan(150);
 expect(dragged.x).toBeLessThan(210);
 expect(landing(dragged.x,0,150)).toEqual({kind:'edge',at:150,velocity:0});
 expect(landing(0,60,150)).toEqual({kind:'rest'});
 expect(landing(0,200,150)).toEqual({kind:'glide'});
 const thrown=landing(0,9000,150);
 expect(thrown).toEqual({kind:'edge',at:150,velocity:900});
});
