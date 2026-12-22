import {sideOf,type Target} from './cutout-model';

/**
 * Sharpens the small mask with the photo itself. Each output pixel averages the distances of the 25
 * nearest mask texels, giving more weight to those whose colour matches the pixel, so the edge follows
 * the photo at any size. The mask, its colours and the brush are the same images in preview and export.
 * Distances and widths are in mask texels, which are a fixed share of the photo.
 */
export const cutoutShaderSource=`
uniform shader photo;
uniform shader mask;
uniform shader guide;
uniform shader brush;
uniform float2 size;
uniform float2 grid;
uniform float2 brushGrid;
uniform float side;
uniform float shift;
uniform float soft;
uniform float overlay;
half4 main(float2 p){
 float3 c=float3(photo.eval(p).rgb);
 float2 g=p/size*grid;
 float2 cell=floor(g)+.5;
 float sum=0.;
 float total=0.;
 float3 kept=float3(0.);
 float keptTotal=0.;
 for(int y=-2;y<=2;y++){
  for(int x=-2;x<=2;x++){
   float2 q=cell+float2(float(x),float(y));
   float reach=max(0.,1.-length(q-g)/2.5);
   q=clamp(q,float2(.5),grid-.5);
   float3 color=float3(guide.eval(q).rgb);
   float3 difference=color-c;
   float distance=(float(mask.eval(q).r)*255.-128.)/16.*side;
   float place=reach*reach;
   float weight=place*(exp(-dot(difference,difference)*70.)+.002);
   sum+=weight*distance;
   total+=weight;
   float inside=place*clamp(distance-.5,0.,1.);
   kept+=color*inside;
   keptTotal+=inside;
  }
 }
 float width=max(soft,.6*grid.x/size.x);
 float alpha=smoothstep(-width,width,sum/max(total,1e-6)+shift);
 float4 stroke=float4(brush.eval(p/size*brushGrid));
 float painted=side>0.?stroke.r:stroke.a-stroke.r;
 alpha=clamp(alpha*(1.-stroke.a)+painted,0.,1.);
 if(overlay>.5){
  float3 veil=mix(c*.35,float3(.85,.3,.24),.55);
  return half4(half3(mix(veil,c,alpha)),1.);
 }
 // Half-covered pixels still carry the old background, so they borrow the colour of the kept side.
 if(keptTotal>0.)c=mix(c,kept/keptTotal,(1.-alpha)*.8*min(1.,keptTotal));
 return half4(half3(c*alpha),half(alpha));
}`;

export type Edge={shift:number;soft:number};
export const defaultEdge:Edge={shift:0,soft:1};
export type Size={width:number;height:number};
export type Look={target:Target;keep:boolean;edge:Edge;overlay:boolean};

export function cutoutUniforms({target,keep,edge,overlay}:Look,size:Size,grid:Size,brush:Size){
 return {
  size:[size.width,size.height],
  grid:[grid.width,grid.height],
  brushGrid:[brush.width,brush.height],
  side:sideOf(target,keep),
  shift:edge.shift,
  soft:edge.soft,
  overlay:overlay?1:0,
 };
}
