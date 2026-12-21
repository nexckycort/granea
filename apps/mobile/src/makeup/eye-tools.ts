import {bounded,isObject} from '../lib/validate';

export const lenses=[
 {name:'Miel',color:'#C89345'},{name:'Avellana',color:'#97814F'},{name:'Verde oliva',color:'#788B52'},
 {name:'Azul océano',color:'#508BB8'},{name:'Gris',color:'#8A99A6'},{name:'Ámbar',color:'#D27B2A'},
 {name:'Violeta',color:'#9364BC'},{name:'Turquesa',color:'#32ABAC'},{name:'Esmeralda',color:'#26906B'},{name:'Rojo',color:'#BF3946'},
] as const;
export const eyeLabels={lens:'Lentillas',brightness:'Brillo',sharpness:'Nitidez',whites:'Blancos',catchlight:'Reflejos'} as const;
export type EyeTool=keyof typeof eyeLabels;
export const eyeTools=Object.keys(eyeLabels) as EyeTool[];
export type EyeEdit=Record<EyeTool,number>&{color:string};
export const neutralEyes:EyeEdit={color:lenses[0].color,lens:0,brightness:0,sharpness:0,whites:0,catchlight:0};

export function eyesActive(value?:EyeEdit):value is EyeEdit{
 return !!value&&eyeTools.some(key=>value[key]>0);
}
export function decodeEyes(value:unknown):EyeEdit|undefined{
 if(!isObject(value))return;
 const result={...neutralEyes};
 for(const key of eyeTools)result[key]=bounded(value[key],0,100,0);
 const lens=lenses.find(item=>item.color===value.color);
 if(lens)result.color=lens.color;
 else result.lens=0;
 return eyesActive(result)?result:undefined;
}
export function scaleEyes(value:EyeEdit|undefined,scale:number){
 if(!value||!scale)return;
 const result={...value};
 for(const key of eyeTools)result[key]*=scale;
 return result;
}
