import {useEffect,useMemo,type ReactNode} from 'react';
import {AlphaType,ColorType,FilterMode,ImageShader,MipmapMode,Shader,Skia,TileMode,processUniforms,type SkShader} from '@shopify/react-native-skia';
import type {RetouchPlan} from './makeup-shader';

type Table=NonNullable<RetouchPlan['table']>;
const effects=new Map<string,ReturnType<typeof Skia.RuntimeEffect.Make>>();
function effectFor(source:string){
 const cached=effects.get(source);
 if(cached!==undefined)return cached;
 const effect=Skia.RuntimeEffect.Make(source);
 effects.set(source,effect);
 return effect;
}

function makeTable({bytes,width,height}:Table){
 const data=Skia.Data.fromBytes(bytes);
 try{return Skia.Image.MakeImage({width,height,colorType:ColorType.RGBA_8888,alphaType:AlphaType.Opaque},data,width*4);}
 finally{data.dispose();}
}

/** A shader that a graphics driver rejects leaves the photo without retouching instead of blank. */
export function RetouchShader({plan,children}:{plan:RetouchPlan;children:ReactNode}){
 const {table}=plan;
 const texture=useMemo(()=>table?makeTable(table):null,[table]);
 useEffect(()=>()=>texture?.dispose(),[texture]);
 const effect=effectFor(plan.source);
 if(!effect||(table&&!texture))return <>{children}</>;
 return <Shader source={effect} uniforms={plan.uniforms}>
  {children}
  {table&&texture?<ImageShader image={texture} tx="clamp" ty="clamp" fit="fill" x={0} y={0} width={table.width} height={table.height} sampling={{filter:FilterMode.Nearest,mipmap:MipmapMode.None}}/>:null}
 </Shader>;
}

/** The same plan for an export, where failing is better than saving a photo without its retouching. */
export function retouchShader(plan:RetouchPlan,photo:SkShader,own:<T extends {dispose():void}>(resource:T)=>T){
 const effect=effectFor(plan.source);
 const texture=plan.table?makeTable(plan.table):undefined;
 if(texture)own(texture);
 if(!effect||texture===null)throw new Error('No se pudo iniciar el maquillaje.');
 const table=texture?[own(texture.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Nearest,MipmapMode.None))]:[];
 return own(effect.makeShaderWithChildren(processUniforms(effect,plan.uniforms),[photo,...table]));
}
