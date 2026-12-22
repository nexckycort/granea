import {finite,isObject} from '../lib/validate';

/** Codes shared by the Swift and Kotlin sides of `modules/granea-raw`. */
const messages:Readonly<Record<string,string>>={
 ERR_RAW_FORMAT:'Este archivo RAW no es compatible con este dispositivo.',
 ERR_RAW_COMPRESSED:'Este DNG está comprimido. En Android solo se pueden revelar los DNG sin comprimir.',
 ERR_RAW_SIZE:'Este RAW supera el tamaño máximo admitido (64 MP).',
 ERR_RAW_MEMORY:'No hay memoria suficiente para revelar este RAW. Cierra otras aplicaciones e inténtalo de nuevo.',
 ERR_RAW_DAMAGED:'El archivo RAW está dañado o incompleto.',
};
const fallback='No se pudo revelar el archivo RAW.';

/** Native errors carry technical text, so only the code decides what the user reads. */
export function rawErrorMessage(error:unknown){
 const code=isObject(error)?error.code:undefined;
 return typeof code==='string'&&Object.hasOwn(messages,code)?messages[code]:fallback;
}

/** The library stores the developed JPEG, so its name must not claim to be the RAW file. */
export const developedName=(name:string)=>(name.replace(/\.[a-z0-9]{2,4}$/i,'')||'RAW')+'.jpg';

export function developedSize(value:unknown){
 if(!isObject(value)||!finite(value.width)||!finite(value.height)||value.width<1||value.height<1)throw new Error(fallback);
 return {width:value.width,height:value.height};
}
