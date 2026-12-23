import {expect,test} from 'bun:test';
import {dimensions,ratios} from '../src/collage/composition';
import {crop} from '../src/collage/layout';
import {allowedScales,defaultScale,fitScale,maxPagePixels,openSurface,photoEdge} from '../src/collage/resolution';

test('the default export is sharper than 1080 px and every offered scale fits in memory',()=>{
 expect(defaultScale).toBeGreaterThan(1);
 for(const ratio of ratios){
  const [width,height]=dimensions[ratio];
  expect(allowedScales(ratio)).toContain(defaultScale);
  for(const scale of allowedScales(ratio))expect(width*height*scale**2).toBeLessThanOrEqual(maxPagePixels);
 }
 expect(allowedScales('3:4')).toEqual([1,2,3]);
 expect(fitScale('3:4',3)).toBe(3);
 expect(fitScale('21:9',3)).toBe(2);
});

test('photos render with exactly the pixels their opening needs, within the memory limit',()=>{
 const box={x:0,y:0,width:500,height:700},photo={uri:'',preview:'',zoom:1.5,horizontal:.3,vertical:0};
 for(const [width,height] of [[4000,3000],[3000,4000],[1000,1000]])for(const scale of [1,2,3]){
  const drawn=crop(box,width,height,photo);
  const edge=photoEdge(box,width,height,photo.zoom,scale);
  expect(Math.abs(edge-Math.max(drawn.width,drawn.height)*scale)).toBeLessThanOrEqual(1);
 }
 const edge=photoEdge({width:3240,height:1440},4000,3000,3,3);
 expect(edge*edge*.75).toBeLessThan(16_100_000);
});

test('a failed surface falls back to a smaller scale, and a retry keeps the scale of its saved pages',()=>{
 const tried:number[][]=[];
 const limited=(max:number)=>(width:number,height:number)=>{tried.push([width,height]);return width<=max?{width}:null;};
 expect(openSurface(limited(2160),1080,1440,3)).toEqual({surface:{width:2160},scale:2});
 expect(tried).toEqual([[3240,4320],[2160,2880]]);
 expect(openSurface((width)=>{if(width>1080)throw new Error('native');return {width};},1080,1440,2).scale).toBe(1);
 expect(()=>openSurface(limited(1080),1080,1440,2,true)).toThrow('memoria');
 expect(()=>openSurface(()=>null,1080,1440,3)).toThrow('memoria');
});
