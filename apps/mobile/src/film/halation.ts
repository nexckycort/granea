/**
 * Halation: light that crosses the film, bounces off the back and exposes it again around bright areas, mostly in the
 * red layer. The glow is built on a small map, whose size depends only on the photo and never on the output. A preview,
 * the tiles of an export and the viewfinder therefore blur the same picture, and a wide glow costs as much as a tight one.
 *
 * 1. `glowSource` keeps the highlights of the photo, in linear light.
 * 2. `blurSource` runs twice, across and down. Red holds the tight glow and green the wide one.
 * 3. `halationSource` adds what exceeds the light of each pixel, so a lamp glows around itself and a white wall stays white.
 */
export type HalationSettings={amount:number;intensity:number;radius?:number;threshold?:number};
export const halationRadius=30,halationThreshold=70;

/** Sizes of the map in its own pixels. The wide glow is 2% of the short side of the photo. */
const mapShort=160,wideSigma=3.2,tightSigma=.8;
export const blurReach=8;

/** Values between 0 and 1 are stored as their square root, or eight bits would show bands in dark areas. */
const light=`
float luminance(float3 c){return dot(c,float3(.45,.45,.1));}
float3 linearLight(float3 c){return mix(c/12.92,pow((c+.055)/1.055,float3(2.4)),step(float3(.04045),c));}
float3 encodedLight(float3 c){return mix(c*12.92,1.055*pow(max(c,float3(.0001)),float3(.4166667))-.055,step(float3(.0031308),c));}
float highlight(float3 c,float threshold){
 float t=clamp((luminance(c)-threshold)/(1.-threshold),0.,1.);
 return t*t*(3.-2.*t);
}
`;

/**
 * `unit` is the short side of the framed photo. The viewfinder draws frames that are larger than the photo they hold.
 * Larger glows need no more detail, so the map of `mapSide` shrinks instead of taking more samples.
 */
export const mapSide=(radius=halationRadius)=>radius>halationRadius?Math.round(mapShort*halationRadius/radius):mapShort;
export function halationMap(width:number,height:number,unit:number,short:number){
 'worklet';
 const cell=Math.max(1,unit)/short;
 return {width:Math.max(1,Math.round(width/cell)),height:Math.max(1,Math.round(height/cell))};
}

/** Weights of the two blurs, from the centre outwards. Each pair holds the tight and the wide one. */
export function halationWeights(radius=halationRadius){
 const size=Math.min(1,radius/halationRadius);
 const weights=[tightSigma,wideSigma].map(base=>{
  const sigma=Math.max(.3,base*size);
  const raw=Array.from({length:blurReach+1},(_,i)=>Math.exp(-(i*i)/(2*sigma*sigma)));
  const total=raw.reduce((sum,value,i)=>sum+value*(i?2:1),0);
  return raw.map(value=>value/total);
 });
 return Array.from({length:blurReach+1},(_,i)=>[weights[0]![i]!,weights[1]![i]!]).flat();
}

/** Encoded brightness where highlights begin, as linear light. */
export const halationFloor=(threshold=halationThreshold)=>Math.min(.98,((Math.min(100,threshold)/100+.055)/1.055)**2.4);

/** How many reads per side each third of a map pixel needs to see every pixel of the photo. */
export function glowReads(width:number,mapWidth:number){
 'worklet';
 const cell=width/mapWidth/3;
 return cell>5?4:cell>2?2:1;
}

/**
 * Averages first and measures the light after, at three times the detail of the map. Otherwise a small lamp would be
 * brighter in a large export than in its preview.
 */
export const glowSource=(reads:number)=>`
uniform shader photo;
uniform float2 cellSize;
uniform float threshold;
${light}
half4 main(float2 p){
 float glow=0.;
 for(int j=0;j<3;j++)for(int i=0;i<3;i++){
  float2 cell=(floor(p)+float2(float(i),float(j))/3.)*cellSize;
  float3 mean=float3(0.);
  for(int y=0;y<${reads};y++)for(int x=0;x<${reads};x++)
   mean+=photo.eval(cell+(float2(float(x),float(y))+.5)/${reads}.*cellSize/3.).rgb;
  glow+=highlight(linearLight(mean/${reads*reads}.),threshold);
 }
 float value=sqrt(glow/9.);
 return half4(value,value,0.,1.);
}
`;

export const blurSource=`
uniform shader glow;
uniform float2 direction;
uniform float2 weights[${blurReach+1}];
half4 main(float2 p){
 float2 centre=glow.eval(p).rg;
 float2 sum=centre*centre*weights[0];
 ${Array.from({length:blurReach},(_,i)=>`{float2 a=glow.eval(p+direction*${i+1}.).rg,b=glow.eval(p-direction*${i+1}.).rg;sum+=(a*a+b*b)*weights[${i+1}];}`).join('\n ')}
 return half4(sqrt(sum),0.,1.);
}
`;

/** Reads per output pixel: one of the photo and four of the map, plus the work on the map spread over a preview. */
export const halationSamples=7;

/** The map is enlarged with a smooth cubic curve in four reads, because a plain one leaves diamonds around small lamps. */
export const halationSource=`
uniform shader sourceImage;
uniform shader glowMap;
uniform float2 cellSize;
uniform float threshold;
uniform float amount;
uniform float strength;
uniform float neutral;
${light}
float2 smoothGlow(float2 p){
 float2 cell=p-.5,f=fract(cell),i=floor(cell);
 float2 near=1.-f,w0=near*near*near/6.,w1=(4.-6.*f*f+3.*f*f*f)/6.,w3=f*f*f/6.,w2=1.-w0-w1-w3;
 float2 a=w0+w1,b=w2+w3,from=i-.5+w1/a,to=i+1.5+w3/b;
 float2 top=glowMap.eval(from).rg*a.x+glowMap.eval(float2(to.x,from.y)).rg*b.x;
 float2 bottom=glowMap.eval(float2(from.x,to.y)).rg*a.x+glowMap.eval(to).rg*b.x;
 float2 value=top*a.y+bottom*b.y;
 return value*value;
}
half4 main(float2 p){
 half4 base=sourceImage.eval(p);
 float3 c=linearLight(clamp(base.rgb,0.,1.));
 float own=highlight(c,threshold);
 float2 glow=1.-exp(-max(smoothGlow(p/cellSize)-own,0.)*float2(3.,5.));
 float3 tight=mix(float3(1.,.3,.06),float3(.2),neutral),wide=mix(float3(1.,.13,.02),float3(.2),neutral);
 float3 halo=(glow.x*tight*.55+glow.y*wide*.4)*amount*(1.-own);
 float3 result=encodedLight(1.-(1.-c)*(1.-min(halo,1.)));
 return half4(mix(base.rgb,result,strength),base.a);
}
`;

/** Uniforms of the last step. `neutral` is for a glow over a photo that is already black and white. */
export const halationUniforms=({amount,intensity,threshold}:HalationSettings,cellSize:readonly [number,number],neutral=false)=>({
 cellSize,threshold:halationFloor(threshold),amount:amount/50,strength:intensity/100,neutral:neutral?1:0,
});
