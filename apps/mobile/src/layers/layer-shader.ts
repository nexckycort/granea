import {filmKind,photoShare} from '../frames/film-geometry';
import {filmCode,filmDeclarations,printDeclaration} from '../frames/film-shader';
import {lightKind} from './layer-lights';
import {layerLimit,pointEffects} from './layers';
import {lightCode,lightDeclarations,organicGrain,organicNoise} from './light-shader';

const declarations=`
uniform shader composed;
uniform float4 operations[${layerLimit}];
uniform float2 layerSize;
float hashCell(float2 cell){return fract(sin(dot(cell,float2(12.9898,78.233)))*43758.5453);}

float3 filmFrame(float3 c,float2 uv,float kind,float amount){
   float vertical = kind == 34. ? amount * 1.25 : amount;
   float border = max(max(step(uv.x,amount),step(1.-amount,uv.x)),
                      max(step(uv.y,vertical),step(1.-vertical,uv.y)));
   float3 paper = kind == 36. ? float3(.94,.92,.86) :
                  kind == 37. ? float3(.88,.90,.92) : float3(.055,.046,.038);
   if(kind==34.){
    float edge=min(uv.y,1.-uv.y)/vertical;
    float sprocket=step(.25,fract(uv.x*15.))*step(fract(uv.x*15.),.68)*step(.22,edge)*step(edge,.67);
    paper=mix(paper,float3(.55,.49,.40),sprocket);
   }
   if(kind==36.)paper*=.84+.16*step(.48,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y))/amount);
   return mix(c,paper,border);
}
`;

const border=(light:boolean)=>`float bottom = ${light} ? amount*2.4 : amount;
   float border = max(max(step(uv.x,amount),step(1.-amount,uv.x)),
                      max(step(uv.y,amount),step(1.-bottom,uv.y)));
   float3 paper = ${light} ? float3(.97,.95,.89) : float3(.065,.057,.05);
   next = mix(c,paper,border);`;

const pointCode:Record<number,string>={
 1:`next = c * exp2(amount * 2.);`,
 2:`next = (c-.5)*(1.+amount)+.5;`,
 3:`next = mix(float3(y),c,1.+amount);`,
 4:`next = pow(max(c,float3(0.)),float3(1./amount));`,
 5:`next = mix(c,1.-c,amount);`,
 6:`next = float3(step(amount,y));`,
 7:`float levels = max(1.,floor(amount*100.+.5)-1.);
   next = floor(c*levels+.5)/levels;`,
 8:`next = mix(c,float3(y),amount);`,
 9:`next = mix(c,float3(.22),amount*(1.-y));`,
 10:`next = c*float3(1.+amount*.24,1.,1.-amount*.27);`,
 11:`float2 cell = floor(uv*mix(1600.,240.,op.w));
   float noise = hashCell(cell)-.5;
   next = c+noise*amount*.28;`,
 12:`next = c*(1.-amount*smoothstep(.22,.72,length(uv-.5)));`,
 13:`next = mix(c,mix(float3(.06,.14,.23),float3(.98,.77,.48),y),amount);`,
 14:`next = c+amount*.3*y*y;`,
 15:`next = c+amount*.25*(1.-y)*(1.-y);`,
 16:`next = mix(float3(y),c,1.+amount*(1.-(max(max(c.r,c.g),c.b)-min(min(c.r,c.g),c.b))));`,
 17:`next = c*float3(1.+amount*.1,1.-amount*.22,1.+amount*.1);`,
 18:`next = c+amount*.23*smoothstep(.65,1.,y);`,
 19:`next = c+amount*.23*(1.-smoothstep(0.,.35,y));`,
 20:`next = c*(1.-amount*.45*step(.5,fract(uv.y*240.)));`,
 21:border(false),
 22:border(true),
 23:`float leak = exp(-uv.x*7.)*exp(-abs(uv.y-.35)*2.4)*amount;
   next = 1.-(1.-c)*(1.-leak*float3(1.,.43,.13));`,
 24:`float2 grid=uv*180.;
   float2 cell=floor(grid);
   float speck=step(1.-amount*.08,hashCell(cell))*(1.-smoothstep(.1,.23,length(fract(grid)-.5)));
   next=c+speck*(hashCell(cell+17.)-.35);`,
 25:`float x=uv.x*320.;
   float column=floor(x);
   float scratch=step(1.-amount*.035,hashCell(float2(column,7.)))*step(.87,fract(x));
   scratch*=smoothstep(.12,.42,1.-abs(uv.y-hashCell(float2(column,26.)))*2.);
   next=c+scratch*.24;`,
 26:`next=c+amount*mix(float3(-.12,.03,.16),float3(.12,.04,-.13),y);`,
 27:`float rad=amount*1.74532925;
   float3 axis=float3(.57735027);
   next=c*cos(rad)+cross(axis,c)*sin(rad)+axis*dot(axis,c)*(1.-cos(rad));`,
 28:`next=c+amount*float3(.12,-.045,-.10)*(.35+.65*y);`,
 29:`next=mix(c,amount>0.?c.gbr:c.brg,abs(amount));`,
 30:`next=(c-amount)/(1.-amount);`,
 31:`next=c/amount;`,
 32:`next=c-amount*.32*pow(max(c-.45,0.)/.55,float3(2.));`,
 33:`next=c+amount*.32*pow(1.-c,float3(3.));`,
 34:`next=filmFrame(c,uv,34.,amount);`,
 35:`next=filmFrame(c,uv,35.,amount);`,
 36:`next=filmFrame(c,uv,36.,amount);`,
 37:`next=filmFrame(c,uv,37.,amount);`,
};

const organicGrainKind=38;
/** The new grain, sized from the short side of the frame so its crystals stay round in any aspect ratio. */
const organicGrainCode=`float unit=min(layerSize.x,layerSize.y);
   next=c+organicGrain(uv*layerSize/unit,mix(1400.,280.,sqrt(op.w)),unit)*amount*.37*grainWeight(c);`;

function particles(type:string){
 const dust=type==='camera-dust';
 const rays=type==='kira-diamond'?'max(0.,1.-pow(sqrt(q.x)+sqrt(q.y),2.))':
  'exp(-min(q.x,q.y)*42.)*max(0.,1.-r)'+(type==='kira-star'?'+exp(-abs(q.x-q.y)*32.)*max(0.,.85-r)':'');
 return `
   float2 grid=uv*layerSize/min(layerSize.x,layerSize.y)*${dust?'98.':'9.'};
   float2 cell=floor(grid);
   float2 jitter=float2(hashCell(cell+12.),hashCell(cell+71.));
   float2 q=abs(fract(grid)-.5-(jitter-.5)*.32)/(.03+op.w*.3);
   float r=length(q);
   float hit=step(hashCell(cell+3.),amount*${dust?'.11':type==='glints'?'(.12+.88*y)':'.65'})*sign(amount);
   ${dust?'next=c+hit*(jitter.x-.35)*(1.-smoothstep(.22,.74,r));':
   `float sparkle=(${rays})+exp(-r*9.)+.17*max(0.,1.-r);
   next=c+hit*sparkle*float3(1.,.91,.73);`}
 `;
}

function codeOf(kind:number,index:number){
 const type=pointEffects[kind-1]?.id;
 if(type&&(type==="glints"||type==="camera-dust"||type.startsWith("kira-")))return particles(type);
 if(kind===organicGrainKind)return organicGrainCode;
 const light=lightKind(pointEffects[kind-1]?.id??'');
 return light?lightCode(light,index):pointCode[kind]??'';
}

/** The camera draws buffers that are uncropped and may be turned or mirrored. `frameAxes` leads from there to the photo. */
const framedPosition=`float2 fromCentre=p/frameSize-.5;
  float2 uv=float2(dot(fromCentre,frameAxes.xy),dot(fromCentre,frameAxes.zw))+.5;`;

const filmOf=(kind:number)=>filmKind(pointEffects[kind-1]?.id??'');

/**
 * `printed` adds the text of the film edge, which arrives as a second child. The viewfinder leaves it out, because its
 * shaders run on another thread and take only the camera frame.
 */
export function specializeLayerShader(operations:readonly number[],framed=false,printed=false) {
 const lights=[...new Set(operations)].flatMap(kind=>lightKind(pointEffects[kind-1]?.id??'')??[]);
 const added=operations.includes(organicGrainKind);
 const films=operations.flatMap(kind=>filmOf(kind)??[]);
 // Film makes room by shrinking what is below it around the centre, which no turn, mirror or crop of a frame moves.
 const total=films.reduce((scale,film)=>scale/photoShare(film),1);
 let grow=total;
 const position=()=>`uv=(framed-.5)*${grow.toFixed(6)}+.5;`;
 const start=films.length?`float2 framed=uv;\n  ${position()}\n  float alpha=inputColor.a;`:'';
 const steps=operations.map((kind,index)=>{
  const film=filmOf(kind);
  if(!film)return `
  {
   float4 op=operations[${index}];
   float amount=op.y;
   float y=dot(c,float3(0.2126,0.7152,0.0722));
   float3 next=c;
   ${codeOf(kind,index)}
   c=clamp(mix(c,next,op.z),0.,1.);
  }
 `;
  grow*=photoShare(film);
  return `
  ${position()}
  {
   float4 op=operations[${index}];
   ${filmCode(film,printed)}
  }
 `;
 }).join('');
 const centre=framed?'frameSize*.5':'layerSize*.5';
 return `${declarations}${lights.length?`uniform float4 lights[${layerLimit}];\n`:''}${framed?'uniform float2 frameSize;\nuniform float4 frameAxes;\n':''}
${films.length?filmDeclarations+(printed?printDeclaration:''):''}${lights.length||added?organicNoise:''}${added?organicGrain:''}${lightDeclarations(lights)}
 half4 main(float2 p){
  float4 inputColor=composed.eval(${films.length?`(p-${centre})*${total.toFixed(6)}+${centre}`:'p'});
  float3 c=inputColor.rgb/max(inputColor.a,0.0001);
  ${framed?framedPosition:'float2 uv=p/layerSize;'}
  ${start}
  ${steps}
  return ${films.length?'half4(c*alpha,alpha)':'half4(c*inputColor.a,inputColor.a)'};
 }
 `;
}

export function pointKinds(values:{operations:number[];count:number}){
 return Array.from({length:values.count},(_,index)=>values.operations[index*4]);
}
