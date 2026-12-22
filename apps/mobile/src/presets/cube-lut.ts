export const maxCubeEdge=33;
export const maxCubeFileBytes=2*1024*1024;

type Triple=[number,number,number];
export type CubeLut={edge:number;data:string;domainMin:Triple;domainMax:Triple};

function triple(values:string[]):Triple{
 if(values.length!==3||values.some(value=>!value.trim()||!Number.isFinite(Number(value))))throw new Error('Color o dominio .cube no válido.');
 return [Number(values[0]),Number(values[1]),Number(values[2])];
}

export function parseCube(source:string):CubeLut{
 let edge=0;
 let domainMin:Triple=[0,0,0],domainMax:Triple=[1,1,1];
 const entries:Triple[]=[];
 for(const line of source.split(/\r?\n/)){
  const row=line.split('#',1)[0].trim();
  if(!row)continue;
  const [head,...parts]=row.split(/\s+/);
  if(head==='TITLE')continue;
  if(head==='LUT_3D_SIZE'){
   edge=Number(parts[0]);
   if(parts.length!==1||!Number.isInteger(edge)||edge<2||edge>maxCubeEdge)throw new Error('Los LUT 3D admitidos tienen tamaños de 2 a 33.');
  }else if(head==='DOMAIN_MIN')domainMin=triple(parts);
  else if(head==='DOMAIN_MAX')domainMax=triple(parts);
  else{
   if(!edge||entries.length>=edge**3)throw new Error('Tabla .cube no válida o tipo de LUT no admitido.');
   entries.push(triple([head,...parts]));
  }
 }
 if(!edge||entries.length!==edge**3||domainMin.some((minimum,index)=>minimum>=domainMax[index]))throw new Error('Tabla .cube incompleta o dominio no válido.');
 const bytes=new Uint8Array(entries.length*4);
 entries.forEach((rgb,index)=>{
  for(let channel=0;channel<3;channel++)bytes[index*4+channel]=Math.round(Math.min(1,Math.max(0,rgb[channel]))*255);
  bytes[index*4+3]=255;
 });
 let binary='';
 for(let offset=0;offset<bytes.length;offset+=4096)binary+=String.fromCharCode(...bytes.subarray(offset,offset+4096));
 return {edge,data:btoa(binary),domainMin,domainMax};
}

/** Extra padding hides missing bytes, and a table that is short by one cannot become a texture. */
function encodesBytes(data:string,count:number){
 const padding=(3-count%3)%3;
 return data.length===4*Math.ceil(count/3)&&/^[A-Za-z0-9+/]+={0,2}$/.test(data)&&data.indexOf('=')===(padding?data.length-padding:-1);
}

export function validateCube(value:unknown):CubeLut|undefined{
 if(typeof value!=='object'||value===null)return;
 const {edge,data,domainMin,domainMax}=value as Partial<CubeLut>;
 if(typeof edge!=='number'||!Number.isInteger(edge)||edge<2||edge>maxCubeEdge||
  typeof data!=='string'||!encodesBytes(data,edge**3*4)||
  !Array.isArray(domainMin)||!Array.isArray(domainMax)||domainMin.length!==3||domainMax.length!==3||
  !domainMin.every(Number.isFinite)||!domainMax.every(Number.isFinite)||
  domainMin.some((value,index)=>value>=domainMax[index]))return;
 return {edge,data,domainMin,domainMax};
}

export const lutShaderSource=`
uniform shader inputImage;
uniform shader lutTexture;
uniform float edge;
uniform float strength;
uniform float3 domainMin;
uniform float3 domainMax;
half4 main(float2 position) {
 half4 source=inputImage.eval(position);
 float3 rgb=source.rgb/max(source.a,.0001);
 float3 cell=clamp((rgb-domainMin)/(domainMax-domainMin),0.,1.)*(edge-1.);
 float blue=floor(cell.b);
 // Each blue slice spans edge rows. Hardware bilinear filtering handles red and green.
 float2 first=float2(cell.r+.5,blue*edge+cell.g+.5);
 float2 second=float2(cell.r+.5,min(blue+1.,edge-1.)*edge+cell.g+.5);
 float3 mapped=mix(lutTexture.eval(first).rgb,lutTexture.eval(second).rgb,fract(cell.b));
 return half4(mix(rgb,mapped,strength)*source.a,source.a);
}
`;
