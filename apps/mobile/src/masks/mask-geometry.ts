/** Same path as `coords` in the edit shader: from a place in the output to a place in the photo, both normalized. */
export function photoMapper({geom,geometry}:Record<string,number[]>){
 const cos=Math.cos(geom[2]),sin=Math.sin(geom[2]);
 return (u:number,v:number):[number,number]=>{
  const y=(v-.5)*geom[1];
  const x=(u-.5)*geom[0]*(1+geometry[2]*y)*geom[3]*geometry[0];
  return [(cos*x+sin*y)*geometry[3]/geometry[1]+.5,(-sin*x+cos*y)*geometry[3]+.5];
 };
}

/** The way back: from a place in the photo to a place in the output. */
export function frameMapper({geom,geometry}:Record<string,number[]>){
 const cos=Math.cos(geom[2]),sin=Math.sin(geom[2]);
 return (px:number,py:number):[number,number]=>{
  const x=(px-.5)*geometry[1]/geometry[3],y=(py-.5)/geometry[3];
  const v=sin*x+cos*y,u=(cos*x-sin*y)/geometry[0]/geom[3]/(1+geometry[2]*v);
  return [u/geom[0]+.5,v/geom[1]+.5];
 };
}

/** Share of the photo's long edge covered by one output pixel at the centre of the frame. */
export function photoScale(map:ReturnType<typeof photoMapper>,width:number,height:number,sourceW:number,sourceH:number){
 const [x,y]=map(.5,.5),[u,v]=map(.5,.5+1/height);
 return Math.hypot((u-x)*sourceW,(v-y)*sourceH)/Math.max(sourceW,sourceH);
}
