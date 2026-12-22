import {browPoints,eyePoints,innerLipPoints,outerLipPoints,strokeCount} from './makeup-geometry';

/**
 * Several faces travel to the shader as a texture with one row per face. Each texel holds a colour or
 * two 12-bit numbers in its red, green and blue bytes, which every GPU reads back exactly. Points are
 * relative to the box of the face and lengths to half its longer side.
 */
const columns=[
 ['contourColor','color',1],['highlightColor','color',1],['blushColor','color',1],['shadowColor','color',1],
 ['linerColor','color',1],['browColor','color',1],['lipColor','color',1],['lens','color',1],
 ['eyeAdjust','fractions',1],['axis','direction',1],['down','direction',1],['feather','length',1],
 ['lipsBox','points',1],['eyeBoxes','points',2],['browBoxes','points',2],['wings','points',2],['strokes','points',strokeCount],
 ['cheeks','ellipse',2],['lids','ellipse',2],['eyeFrames','ellipse',2],['irises','iris',2],['radii','length',strokeCount],
 ['lipsOuter','point',outerLipPoints],['lipsInner','point',innerLipPoints],['eyeRings','point',eyePoints*2],['browRings','point',browPoints*2],
] as const;
type Column=typeof columns[number];
type Name=Column[0];
type Kind=Column[1];
type NamesOf<K extends Kind>=Extract<Column,readonly [string,K,number]>[0];

const formats:Record<Kind,{texels:number;values:number;type:string}>={
 color:{texels:2,values:4,type:'float4'},fractions:{texels:2,values:4,type:'float4'},points:{texels:2,values:4,type:'float4'},
 ellipse:{texels:2,values:4,type:'float4'},iris:{texels:2,values:4,type:'float4'},direction:{texels:1,values:2,type:'float2'},
 point:{texels:1,values:2,type:'float2'},length:{texels:1,values:1,type:'float'},
};
const layout=new Map<Name,{kind:Kind;start:number;count:number}>();
let tableWidth=0;
for(const [name,kind,count] of columns){
 layout.set(name,{kind,start:tableWidth,count});
 tableWidth+=formats[kind].texels*count;
}

/** How the shared effects read one face: from uniforms, or from its row when `parameter` is not empty. */
export type FaceReader={
 parameter:string;argument:string;
 point(name:NamesOf<'point'>,index:string):string;
 item(name:Name,index:string):string;
 load(...names:Name[]):string;
};
const columnOf=(name:Name)=>layout.get(name)!;
const single:ReadonlySet<Name>=new Set<Name>(['lipsBox']);
export const uniformReader:FaceReader={
 parameter:'',argument:'',
 point:(name,index)=>`${name}[${index}]`,
 item:(name,index)=>single.has(name)?name:`${name}[${index}]`,
 load:()=>'',
};
function tableItem(name:Name,index:string){
 const {kind,start}=columnOf(name);
 return `${kind}At(face,${start}.+float(${index})*${formats[kind].texels}.)`;
}
export const tableReader:FaceReader={
 parameter:',float4 face',argument:',face',
 point:tableItem,item:tableItem,
 load:(...names)=>names.map(name=>` ${formats[columnOf(name).kind].type} ${name}=${tableItem(name,'0')};\n`).join(''),
};

/** `face` is the origin and the longer side of the box, then the row. */
export const faceTable=`
float3 bytesAt(float4 face,float column){return floor(float3(faces.eval(float2(column+.5,face.w+.5)).rgb)*255.+.5);}
float2 pairAt(float4 face,float column){
 float3 v=bytesAt(face,column);
 float high=floor(v.g/16.);
 return float2(v.r*16.+high,(v.g-high*16.)*256.+v.b)/4095.;
}
float4 colorAt(float4 face,float column){return float4(bytesAt(face,column)/255.,pairAt(face,column+1.).x);}
float4 fractionsAt(float4 face,float column){return float4(pairAt(face,column),pairAt(face,column+1.));}
float2 directionAt(float4 face,float column){return normalize(pairAt(face,column)*2.-1.);}
float2 pointAt(float4 face,float column){return face.xy+pairAt(face,column)*face.z;}
float lengthAt(float4 face,float column){return pairAt(face,column).x*face.z*.5;}
float4 pointsAt(float4 face,float column){return float4(pointAt(face,column),pointAt(face,column+1.));}
float4 ellipseAt(float4 face,float column){return float4(pointAt(face,column),pairAt(face,column+1.)*face.z*.5);}
float4 irisAt(float4 face,float column){return float4(pointAt(face,column),pairAt(face,column+1.)*float2(face.z*.5,1.));}
`;

/** Packs the uniforms of each face into opaque RGBA rows. */
export function packFaces(people:Record<string,number[]>[]){
 const bytes=new Uint8Array(tableWidth*people.length*4).fill(255);
 people.forEach((values,row)=>{
  const [left=0,top=0,right=0,bottom=0]=values.box??[];
  const side=Math.max(right-left,bottom-top,1e-6);
  const pair=(texel:number,x:number,y:number)=>{
   const a=Math.round(Math.min(1,Math.max(0,x))*4095),b=Math.round(Math.min(1,Math.max(0,y))*4095);
   bytes.set([a>>4,(a&15)<<4|b>>8,b&255],(row*tableWidth+texel)*4);
  };
  const point=(texel:number,x:number,y:number)=>pair(texel,(x-left)/side,(y-top)/side);
  const size=(value:number)=>value/side*2;
  for(const [name,{kind,start,count}] of layout){
   const {texels,values:width}=formats[kind];
   for(let index=0;index<count;index++){
    const texel=start+index*texels;
    const [x=0,y=0,z=0,w=0]=(values[name]??[]).slice(index*width,index*width+width);
    if(kind==='color'){
     bytes.set([x,y,z].map(channel=>Math.round(channel*255)),(row*tableWidth+texel)*4);
     pair(texel+1,w,0);
    }else if(kind==='fractions'){pair(texel,x,y);pair(texel+1,z,w);}
    else if(kind==='direction')pair(texel,(x+1)/2,(y+1)/2);
    else if(kind==='length')pair(texel,size(x),0);
    else{
     point(texel,x,y);
     if(kind==='points')point(texel+1,z,w);
     else if(kind==='ellipse')pair(texel+1,size(z),size(w));
     else if(kind==='iris')pair(texel+1,size(z),w);
    }
   }
  }
 });
 return {bytes,width:tableWidth,height:people.length};
}
