import {layerLimit} from './layers';

export const layerShaderSource = `
uniform shader composed;
uniform float4 operations[${layerLimit}];
uniform float count;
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
half4 main(float2 p) {
 float4 inputColor = composed.eval(p);
 float3 c = inputColor.rgb / max(inputColor.a, 0.0001);
 float2 uv = p / layerSize;
 for (int i=0; i<${layerLimit}; ++i) {
  if (float(i) >= count) break;
  float4 op = operations[i];
  float kind = op.x;
  float amount = op.y;
  float y = dot(c,float3(0.2126,0.7152,0.0722));
  float3 next = c;
  if (kind == 1.) next = c * exp2(amount * 2.);
  else if (kind == 2.) next = (c-.5)*(1.+amount)+.5;
  else if (kind == 3.) next = mix(float3(y),c,1.+amount);
  else if (kind == 4.) next = pow(max(c,float3(0.)),float3(1./amount));
  else if (kind == 5.) next = mix(c,1.-c,amount);
  else if (kind == 6.) next = float3(step(amount,y));
  else if (kind == 7.) {
   float levels = max(1.,floor(amount*100.+.5)-1.);
   next = floor(c*levels+.5)/levels;
  }
  else if (kind == 8.) next = mix(c,float3(y),amount);
  else if (kind == 9.) next = mix(c,float3(.22),amount*(1.-y));
  else if (kind == 10.) next = c*float3(1.+amount*.24,1.,1.-amount*.27);
  else if (kind == 11.) {
   float2 cell = floor(uv*mix(1600.,240.,op.w));
   float noise = hashCell(cell)-.5;
   next = c+noise*amount*.28;
  }
  else if (kind == 12.) next = c*(1.-amount*smoothstep(.22,.72,length(uv-.5)));
  else if (kind == 13.) next = mix(c,mix(float3(.06,.14,.23),float3(.98,.77,.48),y),amount);
  else if (kind == 14.) next = c+amount*.3*y*y;
  else if (kind == 15.) next = c+amount*.25*(1.-y)*(1.-y);
  else if (kind == 16.) next = mix(float3(y),c,1.+amount*(1.-(max(max(c.r,c.g),c.b)-min(min(c.r,c.g),c.b))));
  else if (kind == 17.) next = c*float3(1.+amount*.1,1.-amount*.22,1.+amount*.1);
  else if (kind == 18.) next = c+amount*.23*smoothstep(.65,1.,y);
  else if (kind == 19.) next = c+amount*.23*(1.-smoothstep(0.,.35,y));
  else if (kind == 20.) next = c*(1.-amount*.45*step(.5,fract(uv.y*240.)));
  else if (kind == 21. || kind == 22.) {
   float bottom = kind == 22. ? amount*2.4 : amount;
   float border = max(max(step(uv.x,amount),step(1.-amount,uv.x)),
                      max(step(uv.y,amount),step(1.-bottom,uv.y)));
   float3 paper = kind == 22. ? float3(.97,.95,.89) : float3(.065,.057,.05);
   next = mix(c,paper,border);
  }
  else if (kind == 23.) {
   float leak = exp(-uv.x*7.)*exp(-abs(uv.y-.35)*2.4)*amount;
   next = 1.-(1.-c)*(1.-leak*float3(1.,.43,.13));
  }
  else if (kind == 24.) {
   float2 grid=uv*180.;
   float2 cell=floor(grid);
   float speck=step(1.-amount*.08,hashCell(cell))*(1.-smoothstep(.1,.23,length(fract(grid)-.5)));
   next=c+speck*(hashCell(cell+17.)-.35);
  }
  else if (kind == 25.) {
   float x=uv.x*320.;
   float column=floor(x);
   float scratch=step(1.-amount*.035,hashCell(float2(column,7.)))*step(.87,fract(x));
   scratch*=smoothstep(.12,.42,1.-abs(uv.y-hashCell(float2(column,26.)))*2.);
   next=c+scratch*.24;
  }
  else if (kind == 26.) next=c+amount*mix(float3(-.12,.03,.16),float3(.12,.04,-.13),y);
  else if (kind == 27.) {
   float rad=amount*1.74532925;
   float3 axis=float3(.57735027);
   next=c*cos(rad)+cross(axis,c)*sin(rad)+axis*dot(axis,c)*(1.-cos(rad));
  }
  else if (kind == 28.) next=c+amount*float3(.12,-.045,-.10)*(.35+.65*y);
  else if (kind == 29.) next=mix(c,amount>0.?c.gbr:c.brg,abs(amount));
  else if (kind == 30.) next=(c-amount)/(1.-amount);
  else if (kind == 31.) next=c/amount;
  else if (kind == 32.) next=c-amount*.32*pow(max(c-.45,0.)/.55,float3(2.));
  else if (kind == 33.) next=c+amount*.32*pow(1.-c,float3(3.));
  else if (kind >= 34. && kind <= 37.) next=filmFrame(c,uv,kind,amount);
  c = clamp(mix(c,next,op.z),0.,1.);
 }
 return half4(c*inputColor.a,inputColor.a);
}
`;
