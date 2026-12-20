import {layerLimit} from './layers';

export const layerShaderSource = `
uniform shader composed;
uniform float4 operations[${layerLimit}];
uniform float count;
uniform float2 layerSize;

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
   float2 cell = floor(uv*1200.);
   float noise = fract(sin(dot(cell,float2(12.9898,78.233)))*43758.5453)-.5;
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
  c = clamp(mix(c,next,op.z),0.,1.);
 }
 return half4(c*inputColor.a,inputColor.a);
}
`;
