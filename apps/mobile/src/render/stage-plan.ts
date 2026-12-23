/**
 * Graphics drivers inline a child shader at every place it is sampled. Nesting two shaders that each sample
 * several times multiplies the program: compiling it froze the app for minutes and exhausted memory.
 * A shader that samples more than once therefore reads a finished image, never another shader.
 */
export type Link={samples:number};

export function planStages<T extends Link>(links:readonly T[]):T[][]{
 const stages:T[][]=[];
 let current:T[]=[];
 for(const link of links){
  if(link.samples>1&&current.length){
   stages.push(current);
   current=[];
  }
  current.push(link);
 }
 if(current.length)stages.push(current);
 return stages;
}

/** Size of an intermediate image that keeps the source detail the output needs, within a pixel limit. */
export function sourceStageSize(output:{width:number;height:number},source:{width:number;height:number},crop:{w:number;h:number},maxPixels:number){
 const density=Math.min(1,Math.max(output.width/crop.w,output.height/crop.h));
 const needed=Math.max(1,source.width*density/output.width,source.height*density/output.height);
 const limit=Math.max(1,Math.sqrt(maxPixels/(output.width*output.height)));
 const scale=Math.min(needed,limit);
 return {width:Math.max(1,Math.floor(output.width*scale)),height:Math.max(1,Math.floor(output.height*scale))};
}
