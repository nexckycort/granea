/**
 * Offsets of the noise filter in units of its radius. The inner ring averages the grain around a pixel. The outer one
 * mostly serves color, whose noise forms blotches several pixels wide.
 */
const taps=[1,3].flatMap((radius,ring)=>Array.from({length:8},(_,index)=>{
 const angle=(index+ring*.5)*Math.PI/4;
 return {x:radius*Math.cos(angle),y:radius*Math.sin(angle),weight:ring?.3:.85};
}));
export const denoiseSamples=taps.length+1;

const luminance='float lum(float3 c){return dot(c,float3(.2126,.7152,.0722));}';

/** Bilateral filter that judges brightness and color apart. The taps are unrolled, so the sample count is explicit. */
export const denoiseSource=`
uniform shader photo;
uniform float2 reach;
uniform float4 range; // luminance and color tolerance, luminance and color strength
${luminance}
half4 main(float2 p){
 float4 source=photo.eval(p);
 float y=lum(source.rgb);
 float3 tint=source.rgb-y;
 // Shadows carry more noise than highlights.
 float ky=range.x*mix(1.4,.8,y);
 ky=-.5/(ky*ky);
 float kg=-.5/((range.x+.05)*(range.x+.05)),kt=-.5/(range.y*range.y);
 float sumY=y,weightY=1.;
 float3 sumT=tint;
 float weightT=1.;
 float3 s,t;
 float sy,dy,w;
${taps.map(({x,y,weight})=>` s=photo.eval(p+reach*float2(${x.toFixed(5)},${y.toFixed(5)})).rgb;sy=lum(s);t=s-sy;dy=(sy-y)*(sy-y);
 w=${weight.toFixed(2)}*exp(ky*dy);sumY+=w*sy;weightY+=w;
 w=exp(kg*dy+kt*dot(t-tint,t-tint));sumT+=w*t;weightT+=w;`).join('\n')}
 float3 c=mix(y,sumY/weightY,range.z)+mix(tint,sumT/weightT,range.w);
 return half4(clamp(c,0.,1.),source.a);
}
`;

/** Long edge of the editor preview. A radius of one pixel there covers three pixels of a 12 MP photo. */
const referenceEdge=1280;
/** Smaller renders have already averaged the noise away. */
export const denoiseMinEdge=240;

/** `aspect` is the photo's. A cropped output stretches the photo over its own shape, so each axis has its own radius. */
export function denoiseUniforms(noise:number,width:number,height:number,aspect:number){
 const amount=noise/100,long=Math.max(aspect,1)/referenceEdge;
 return {
  reach:[width*long/aspect,height*long],
  range:[.015+.075*amount,.04+.16*amount,Math.min(1,amount*1.5),Math.min(1,amount*3)],
 };
}

/**
 * Removes a neutral veil, `I = J·t + A·(1-t)`, from brightness and lifts color by part of the same factor. Working on
 * brightness keeps greys neutral, and limiting the color gain to what fits in range keeps the hue.
 */
export const dehazeSource=`
uniform shader photo;
uniform shader haze;
uniform float amount;
uniform float airlight;
${luminance}
half4 main(float2 p){
 float4 source=photo.eval(p);
 float3 c=source.rgb;
 float3 map=haze.eval(p).rgb;
 float y=lum(c);
 float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b));
 // The map is coarse, but its slope against brightness follows the edges of the full photo.
 float veil=clamp(map.r+(map.b*2.-1.)*(y-map.g),0.,y)/airlight;
 veil=clamp(veil,0.,1.);
 float3 clear;
 if(amount>0.){
  // Haze is grey, so color such as skin counts as less of it. Sky is as bright as the veil and keeps a longer range.
  float x=veil*(1.-.55*smoothstep(.15,.6,(hi-lo)/max(hi,.001)));
  float t=max(1.-amount*.9*x*(1.-.45*smoothstep(.75,1.,x)),.25);
  float level=y<airlight?airlight+(y-airlight)/t:y;
  float gain=mix(1.,1./t,.5);
  gain=min(gain,min(level/max(y-lo,.0001),(1.-level)/max(hi-y,.0001)));
  clear=level+(c-y)*max(gain,0.);
 }else{
  clear=mix(c,float3(max(airlight,.85)),-amount*(.35+.3*veil));
 }
 return half4(clamp(clear,0.,1.),source.a);
}
`;
