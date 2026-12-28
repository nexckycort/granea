import type {Face} from '../../src/makeup/face.ts';

const ellipse=(cx:number,cy:number,rx:number,ry:number,count:number)=>
 Array.from({length:count},(_,index)=>{
  const angle=index/count*Math.PI*2;
  return [cx+Math.cos(angle)*rx,cy+Math.sin(angle)*ry];
 }).flat();

/** A frontal face in the middle of the photo: eyes at 42% of the height, mouth at 62%. */
export const frontalFace:Face={
 outline:ellipse(.5,.5,.22,.3,36),
 lipsOuter:ellipse(.5,.62,.075,.03,20),
 lipsInner:ellipse(.5,.62,.05,.004,12),
 eyes:[ellipse(.4,.42,.04,.016,16),ellipse(.6,.42,.04,.016,16)],
 brows:[ellipse(.4,.375,.05,.008,10),ellipse(.6,.375,.05,.008,10)],
 noseBridge:[.5,.42,.5,.53],
 noseBase:[.465,.55,.5,.56,.535,.55],
};
export const iris=(x:number)=>[x,.42,x+.012,.42,x,.408,x-.012,.42,x,.432].map(value=>Math.round(value*1e4)/1e4);
