import {fillSamples,gatherSamples} from './lens-math';

/**
 * The passes of the lens blur. Each one is a small program that reads finished images only, and works in linear light.
 * Positions are pixels of the pass, which has the shape of the uncropped photo.
 */
const common=`
uniform float2 size;
uniform float4 focus; // nearness in focus, blur radius per unit of nearness, tolerance, share of the foreground
const float3 luma=float3(.2126,.7152,.0722);
float3 linear(float3 c){return pow(max(c,0.),float3(2.2));}
float3 encoded(float3 c){return pow(max(c,0.),float3(.4545455));}
`;
/** Signed blur radius of a place: positive behind the focus, negative in front of it. */
const blurOf=`
uniform shader depth;
float blurAt(float2 p){
 float d=focus.x-depth.eval(p).r;
 float beyond=max(abs(d)-focus.z,0.)*focus.y;
 return d<0.?-beyond*focus.w:beyond;
}
`;
/** Lights can be brighter than white. They are stored on a cube root scale that ends at this many times white. */
export const range=20;
const packed=`
float3 pack(float3 c){return pow(clamp(c/${range}.,0.,1.),float3(.3333333));}
float3 unpack(float3 v){return v*v*v*${range}.;}
`;

/**
 * Enlarges the depth map with crisp edges. The halfway line of a smooth edge is a clean curve, while the line where the
 * blur starts, near one end of it, follows the steps of the map.
 */
export const edgeSource=`
uniform shader depth;
uniform float reach;
half4 main(float2 p){
 float d=depth.eval(p).r,low=d,high=d;
 for(int i=0;i<8;i++){
  float angle=float(i)*.7853982;
  float other=depth.eval(p+float2(cos(angle),sin(angle))*reach).r;
  low=min(low,other);
  high=max(high,other);
 }
 float range=high-low;
 float crisp=mix(low,high,smoothstep(.3,.7,(d-low)/max(range,.0001)));
 return half4(half3(mix(d,crisp,smoothstep(.04,.12,range))),1.);
}
`;

/** Tiny picture of how far the foreground spills around each place, so sharp pixels know to look for it. */
export const spillSource=`${common}${blurOf}
uniform float2 reach; // widest foreground blur, size of one of these texels
half4 main(float2 texel){
 float2 p=texel*reach.y;
 float most=0.;
 for(int y=-6;y<=6;y++)for(int x=-6;x<=6;x++){
  float2 o=float2(float(x),float(y))*reach.y;
  float spill=-blurAt(p+o);
  // The next pass reads between texels, so each one answers for its neighbours too.
  if(length(o)<=spill+reach.y*1.5)most=max(most,spill);
 }
 return half4(half3(most/max(reach.x,.001)),1.);
}
`;

/** Brings clipped lights back above white and closes the gaps between the samples of the next pass. */
export const fillSource=`${common}${blurOf}${packed}
uniform shader photo;
uniform float3 offsets[${fillSamples-1}];
uniform float3 fill; // radius over the blur of the place, gain of clipped lights, distance to their surroundings
float3 light(float2 p,float gain){
 float3 c=float3(photo.eval(p).rgb);
 float peak=max(c.r,max(c.g,c.b));
 return linear(c)*(1.+gain*pow(smoothstep(.72,1.,peak),2.));
}
half4 main(float2 p){
 float blur=blurAt(p),radius=max(abs(blur)*fill.x,2.6);
 // A lamp stands out from its surroundings. A white shirt or a bright sky does not, and must keep its tones.
 float around=0.;
 for(int i=0;i<8;i++){
  float angle=float(i)*.7853982+.4;
  around+=dot(float3(photo.eval(p+float2(cos(angle),sin(angle))*fill.z*(mod(float(i),2.)<.5?1.:.55)).rgb),luma)*.125;
 }
 float gain=fill.y*(1.-smoothstep(.3,.62,around));
 // The last pixels before an edge mix both sides, so they count for less than the ones farther out of focus.
 float3 sum=light(p,gain)*.12;
 float total=.12;
 if(abs(blur)>.6)for(int i=0;i<${fillSamples-1};i++){
  float2 q=p+offsets[i].xy*radius;
  // Never from a sharper place, so the subject stays out of the background and the background out of the subject.
  float ratio=blurAt(q)/blur;
  float same=smoothstep(.8,.95,ratio)*min(ratio*ratio,9.);
  sum+=light(q,gain)*same;
  total+=same;
 }
 float dither=fract(52.9829189*fract(dot(p,float2(.06711056,.00583715))))-.5;
 return half4(half3(pack(sum/total)+dither/255.),1.);
}
`;

/**
 * Collects the light that lands on each place from the discs around it. A disc behind another surface is cut off by
 * that surface, and one in front of it covers it. The result lies over the sharp photo: its alpha is how much of it shows.
 */
export const gatherSource=`${common}${blurOf}${packed}
uniform shader photo;
uniform shader spill;
uniform float3 offsets[${gatherSamples-1}];
uniform float reach; // widest foreground blur
uniform float3 shape; // cat eye, swirl, rim
half4 main(float2 p){
 float blur=blurAt(p),own=abs(blur);
 float radius=max(own,spill.eval(p).r*reach);
 float3 center=unpack(float3(photo.eval(p).rgb));
 if(radius<.6)return half4(0.);
 float2 axis=(p-size*.5)/(length(size)*.5);
 float away=length(axis);
 axis/=max(away,.0001);
 float area=radius*radius/${gatherSamples}.*4.;
 float3 back=float3(0.),front=float3(0.);
 float backTotal=0.,frontTotal=0.,cover=0.;
 float start=1./max(own*own,area);
 if(blur>=0.){back=center*start;backTotal=start;}
 else{front=center*start;frontTotal=start;cover=min(1.,area*start)*smoothstep(.8,2.2,own);}
 for(int i=0;i<${gatherSamples-1};i++){
  float2 o=offsets[i].xy;
  float ring=offsets[i].z;
  // Away from the middle the barrel of the lens hides part of the aperture.
  float open=1.-smoothstep(.92,1.08,length(o+axis*shape.x*away));
  // Uncorrected field curvature flattens the discs towards the middle, which seems to spin the background.
  o-=axis*dot(o,axis)*shape.y*away*away;
  float2 q=p+o*radius;
  float other=blurAt(q),reachOf=abs(other),far=ring*radius;
  float limit=other>=0.&&blur>=0.?min(reachOf,own):reachOf;
  float inside=clamp((limit-far)/(radius*.18+.5)+.5,0.,1.)*open;
  // Nothing is known outside the photo. Repeating its border would draw streaks.
  if(q.x<0.||q.y<0.||q.x>size.x||q.y>size.y)inside=0.;
  float edge=min(1.,far/max(reachOf,.5));
  float share=inside/max(reachOf*reachOf,max(area,own*own*.5));
  float weight=share*max(.05,1.+shape.z*(edge*edge*2.-1.));
  float3 c=unpack(float3(photo.eval(q).rgb));
  if(other>=0.){back+=c*weight;backTotal+=weight;}
  else{front+=c*weight;frontTotal+=weight;cover+=area*share*smoothstep(.8,2.2,reachOf);}
 }
 cover=min(1.,cover);
 float3 color=backTotal>0.?back/backTotal:front/max(frontTotal,.00001);
 if(frontTotal>0.)color=mix(color,front/frontTotal,cover);
 // Lights above white keep their hue and only turn a little paler.
 float peak=max(color.r,max(color.g,color.b));
 if(peak>1.)color=mix(color/peak,float3(1.),(1.-1./peak)*.35);
 float shown=max(smoothstep(.6,2.2,blur>=0.?own:0.),cover);
 return half4(half3(encoded(color)*shown),shown);
}
`;

export const lightScale=16;
/** Adds up the bright places under each pixel of a tiny picture. Mipmaps would average the packed values instead. */
export const lightsSource=`${common}${packed}
uniform shader photo;
half4 main(float2 p){
 float3 sum=float3(0.);
 for(int y=0;y<8;y++)for(int x=0;x<8;x++){
  float3 c=unpack(float3(photo.eval((p-.5)*${lightScale}.+float2(float(x),float(y))*2.+1.).rgb));
  sum+=c*smoothstep(.25,1.,dot(c,luma));
 }
 return half4(half3(pack(sum/64.)),1.);
}
`;

/** Soft light that spreads from bright places, the look of a lens with spherical aberration. */
export const veilSource=`${common}${packed}
uniform shader photo;
uniform float spread;
half4 main(float2 p){
 float3 sum=float3(0.);
 float total=0.;
 for(int i=0;i<72;i++){
  float n=float(i)+.5,angle=n*2.3999632;
  float r=n/72.;
  float weight=exp(-r*2.2);
  float2 q=p+float2(cos(angle),sin(angle))*r*spread;
  if(q.x<0.||q.y<0.||q.x>size.x||q.y>size.y)continue;
  float3 c=unpack(float3(photo.eval(q).rgb));
  sum+=c*weight*r;
  total+=weight*r;
 }
 return half4(half3(pack(sum/max(total,.001))),1.);
}
`;

/** Reads per pixel: 9 of the photo, 9 of the depth, 7 of the blur and one of the veil. */
export const joinSamples=26;
/**
 * Lays the blur over the sharp photo at the size of the output. Places that are barely out of focus are blurred here,
 * at full detail, so the lower resolution of the blur never shows.
 */
export const joinSource=`${common}${blurOf}${packed}
uniform shader photo;
uniform shader blurred;
uniform shader veil;
uniform float2 stretch; // output pixels per pixel of the photo's own shape
uniform float glow;
uniform float limit;
half4 main(float2 p){
 float blur=blurAt(p);
 float radius=min(abs(blur),limit);
 float3 sharp=linear(float3(photo.eval(p).rgb));
 if(radius>.35){
  float3 sum=sharp;
  float total=1.;
  for(int i=0;i<8;i++){
   float angle=float(i)*.7853982+.3;
   float2 q=p+float2(cos(angle),sin(angle))*radius*.75*stretch;
   float same=1.-smoothstep(.3,.8,abs(blurAt(q)-blur)/(abs(blur)+limit*.2));
   sum+=linear(float3(photo.eval(q).rgb))*same;
   total+=same;
  }
  sharp=sum/total;
 }
 float4 over=float4(blurred.eval(p));
 if(over.a>.98){
  // Evens out the grid of samples inside a disc, and stays away from anything sharp.
  float total=1.;
  for(int i=0;i<6;i++){
   float angle=float(i)*1.0471976+.5;
   float4 near=float4(blurred.eval(p+float2(cos(angle),sin(angle))*blur*.085*stretch));
   if(near.a>.98){over+=near;total+=1.;}
  }
  over/=total;
 }
 float3 c=sharp;
 if(over.a>.002)c=mix(sharp,linear(over.rgb/over.a),over.a);
 if(glow>0.){
  float3 haze=unpack(float3(veil.eval(p).rgb))*glow;
  c=c*(1.-glow*.12)+haze*(1.-c*.6);
 }
 return half4(half3(clamp(encoded(c),0.,1.)),1.);
}
`;
