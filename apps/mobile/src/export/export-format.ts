import type {Settings} from '../editor/model';

export type ExportFormat=Settings['format'];

const fileTypes:Record<ExportFormat,{extension:string;mimeType:string;UTI:string}>={
 JPEG:{extension:'.jpg',mimeType:'image/jpeg',UTI:'public.jpeg'},
 PNG:{extension:'.png',mimeType:'image/png',UTI:'public.png'},
 // The extension decides the type the gallery records.
 HEIF:{extension:'.heic',mimeType:'image/heic',UTI:'public.heic'},
};
export const fileType=(format:ExportFormat)=>fileTypes[format];

/** The saved preference stays as it is, because the library can move to a device that supports it again. */
export const availableFormat=(format:ExportFormat,heif:boolean):ExportFormat=>format==='HEIF'&&!heif?'JPEG':format;
export const exportFormats=(heif:boolean):ExportFormat[]=>heif?['JPEG','HEIF','PNG']:['JPEG','PNG'];

/** HEIF shares each color sample between two pixels per side, so an odd side is rendered one pixel smaller. */
export function formatSize(format:ExportFormat,size:{width:number;height:number}){
 const {width,height}=size;
 if(format!=='HEIF')return {width,height};
 const even=(side:number)=>Math.max(2,side-side%2);
 return {width:even(width),height:even(height)};
}
