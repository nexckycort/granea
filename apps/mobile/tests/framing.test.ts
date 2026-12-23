import {expect,test} from 'bun:test';
import {crop,reframed,type Picture} from '../src/collage/layout';
import {flown,takeoff} from '../src/editor/flight-path';

const box={x:10,y:20,width:200,height:200};
const photo:Picture={uri:'a',preview:'a',zoom:1.5,horizontal:.2,vertical:-.4};
const still={x:0,y:0,stretch:1};

test('a photo in a collage follows the finger exactly',()=>{
 const before=crop(box,400,300,photo);
 const after=crop(box,400,300,{...photo,...reframed(box,400,300,photo,{x:12,y:-9,stretch:1},3)});
 expect(after.x-before.x).toBeCloseTo(12);
 expect(after.y-before.y).toBeCloseTo(-9);
});

test('a photo in a collage always fills its window',()=>{
 for(const move of [{x:900,y:900,stretch:1},{x:-900,y:-900,stretch:.1},{x:0,y:0,stretch:9}]){
  const framing=reframed(box,400,300,photo,move,3);
  const place=crop(box,400,300,{...photo,...framing});
  expect(framing.zoom).toBeGreaterThanOrEqual(1);
  expect(framing.zoom).toBeLessThanOrEqual(3);
  expect(place.x).toBeLessThanOrEqual(box.x+1e-6);
  expect(place.x+place.width).toBeGreaterThanOrEqual(box.x+box.width-1e-6);
  expect(place.y+place.height).toBeGreaterThanOrEqual(box.y+box.height-1e-6);
 }
 // A side without spare photo keeps its value instead of dividing by zero.
 expect(reframed(box,200,200,{...photo,zoom:1},still,3)).toEqual({zoom:1,horizontal:.2,vertical:-.4});
});

test('a pinch keeps the middle of the window still',()=>{
 const before=crop(box,400,300,photo);
 const after=crop(box,400,300,{...photo,...reframed(box,400,300,photo,{x:0,y:0,stretch:1.5},3)});
 expect((110-after.x)/after.width).toBeCloseTo((110-before.x)/before.width);
 expect((120-after.y)/after.height).toBeCloseTo((120-before.y)/before.height);
});

test('a photo takes off covering exactly its thumbnail and lands in place under an open panel',()=>{
 const origin={x:30,y:900,width:120,height:140},place={x:0,y:100,width:400,height:300};
 const panel={scale:.7,y:-60};
 // The panel scales and lifts the photo from outside, around the middle of its place.
 const seen=(at:number)=>{
  const path=flown(takeoff(origin,place),at,panel.scale,panel.y);
  const width=place.width*path.scale*path.cropX*panel.scale,height=place.height*path.scale*path.cropY*panel.scale;
  return {x:200+path.x*panel.scale-width/2,y:250+path.y*panel.scale+panel.y-height/2,width,height};
 };
 for(const key of ['x','y','width','height'] as const)expect(seen(0)[key]).toBeCloseTo(origin[key]);
 const landed=flown(takeoff(origin,place),1,panel.scale,panel.y);
 expect(landed.x).toBeCloseTo(0);
 expect(landed.y).toBeCloseTo(0);
 expect(landed).toMatchObject({scale:1,cropX:1,cropY:1});
});
