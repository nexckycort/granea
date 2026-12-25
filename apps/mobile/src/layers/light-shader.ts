import type {LightKind} from '../camera/viewfinder-look';

/**
 * Noise without a sine. Phones round the sine of large numbers differently, which draws stripes in the grain.
 * Every value here stays small enough for the 23 bits of a mobile float.
 */
export const organicNoise=`
float organicHash(float2 cell){
 float3 q=fract(cell.xyx*.1031);
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float organicNoise(float2 q){
 float2 i=floor(q),f=q-i;
 f=f*f*(3.-2.*f);
 return mix(mix(organicHash(i),organicHash(i+float2(1.,0.)),f.x),
            mix(organicHash(i+float2(0.,1.)),organicHash(i+float2(1.,1.)),f.x),f.y)-.5;
}
`;

/**
 * Fine crystals over clumps, both denser in some areas than in others. The lattices are turned against each other so
 * neither shows. \`pixels\` is the short side of the output: crystals smaller than a pixel average out, as they do when
 * an export is scaled down, so thumbnails do not look grainier than the photo.
 */
export const organicGrain=`
float organicGrain(float2 q,float cells,float pixels){
 float2 a=q*cells;
 float fine=organicNoise(float2(.891*a.x-.454*a.y,.454*a.x+.891*a.y))*min(1.,pixels/cells);
 float2 b=a*.46;
 float clump=organicNoise(float2(.799*b.x+.602*b.y,-.602*b.x+.799*b.y)+57.)*min(1.,pixels/(cells*.46));
 float density=organicNoise(a*.09+113.);
 return (fine*1.2+clump*.62)*(1.+density*.42);
}
// Nothing at black and white and most at mid grey, per channel, so the grain never clips and the mean stays.
float3 grainWeight(float3 c){
 float3 s=4.*c*(1.-c);
 return s*(.35+.65*s);
}
`;

const shared=`
// Bright core with the long tail of light scattered in a lens. It has no edge at any radius.
float scatter(float2 d,float radius){
 float x=1.+dot(d,d)/(radius*radius);
 return 1./(x*x);
}
float bell(float x){return exp(-x*x);}
`;

/**
 * Light added at \`q\`, for a source at \`s\`. Both start at the centre of the frame and count in short sides, so a light
 * keeps its shape at any size and aspect ratio. \`corner\` is half the frame.
 */
const lights:Record<LightKind,string>={
 'warm-veil':`
 float2 d=q-s;
 light=float3(1.,.66,.36)*(.38*scatter(d,.36)+.62*scatter(d,1.15))+float3(.07,.04,.028);`,
 'soft-burn':`
 float2 d=q-s;
 d=float2(cos(angle)*d.x+sin(angle)*d.y,(cos(angle)*d.y-sin(angle)*d.x)*.68);
 float r=length(d)*(1.+organicNoise(q*2.1+9.)*.42+organicNoise(q*4.7+31.)*.14);
 light=float3(1.9*bell(r/.50),1.25*bell(r/.34),.75*bell(r/.20))+float3(.30,.07,.02)*scatter(d,.62);`,
 'orange-glow':`
 float2 d=q-s;
 float ring=bell((length(d)-.44)/.09);
 light=float3(1.,.62,.22)*scatter(d,.14)*.95+float3(1.,.30,.03)*scatter(d,.60)*1.05+float3(1.,.28,.05)*ring*.13
  +float3(1.,.40,.10)*bell(length(q+s*.55)/.13)*.20+float3(.9,.24,.08)*bell(length(q+s*1.05)/.22)*.15;`,
 'faceted-glass':`
 light=float3(1.,.84,.62)*scatter(q-s,.15)*.85+float3(.95,.72,.52)*scatter(q-s,.60)*.26
  +facet(q+s*.30,.105,angle)*float3(1.,.62,.24)*.34
  +facet(q+s*.62,.065,angle)*float3(.40,.95,.66)*.34
  +facet(q+s*.95,.19,angle)*float3(1.,.46,.34)*.32
  +facet(q+s*1.42,.31,angle)*float3(.46,.50,1.)*.28
  +facet(q-s*.42,.045,angle)*float3(1.,.82,.52)*.32;`,
 prism:`
 float2 d=q-s*.45;
 float2 along=float2(cos(angle),sin(angle));
 float u=dot(d,along),v=dot(d,float2(-along.y,along.x))+u*u*.16;
 float width=.115*(1.+.45*u);
 light=(rainbow(v/width)*.42+.05*bell(v/(width*1.8)))*bell((u-.1)/.60)*(1.+organicNoise(float2(u*3.4+3.,v*1.6+8.))*.9)
  +rainbow((v-.36)/(width*1.8))*bell((u+.12)/.46)*.13
  +float3(1.,.90,.78)*scatter(q-s,.30)*.22;`,
 'edge-leak':`
 float2 inward=float2(cos(angle),sin(angle));
 float depth=dot(q,inward)+dot(corner,abs(inward));
 float u=dot(q-s,float2(-inward.y,inward.x));
 float reach=(.42+.58*bell(u/.46))*(1.+organicNoise(float2(u*3.1+17.,4.))*.55+organicNoise(float2(u*8.3+5.,21.))*.16);
 float open=scatter(float2(u,0.),.62);
 light=open*float3(1.75*bell(depth/(.34*reach)),.98*bell(depth/(.205*reach)),.42*bell(depth/(.095*reach)))
  +float3(.26,.055,.015)*open*bell(depth/.62);`,
};

const helpers:Partial<Record<LightKind,string>>={
 // Image of a six-sided aperture. The wide rim leaves it out of focus.
 'faceted-glass':`float facet(float2 d,float radius,float angle){
 d=abs(float2(cos(angle)*d.x+sin(angle)*d.y,cos(angle)*d.y-sin(angle)*d.x));
 float r=mix(max(d.y,d.x*.866+d.y*.5),length(d),.45)/radius;
 return (1.-smoothstep(.42,1.24,r))*(.94+.10*r);
}
`,
 prism:`float3 rainbow(float t){
 return float3(bell((t+.62)/.56)+.38*bell((t-1.18)/.34),bell(t/.52),bell((t-.68)/.56));
}
`,
};

export const lightDeclarations=(kinds:readonly LightKind[])=>kinds.length?shared+kinds.map(kind=>helpers[kind]??'').join(''):'';

/**
 * Exposes the pixel to more light. For weak light it equals a screen blend, and strong light approaches white without
 * reaching a flat area with an edge. The noise is below one level and hides the steps of wide gradients.
 */
export const lightCode=(kind:LightKind,index:number)=>`float unit=min(layerSize.x,layerSize.y);
   float2 corner=layerSize*.5/unit;
   float2 q=(uv-.5)*2.*corner;
   float2 s=(lights[${index}].xy-.5)*2.*corner;
   float angle=lights[${index}].z;
   float3 light=float3(0.);
   {${lights[kind]}
   }
   next=1.-(1.-c)*exp(-light*amount*1.7);
   next+=(organicHash(floor((q+corner)*1400.))-.5)*min(1.,amount*20.)/255.;`;
