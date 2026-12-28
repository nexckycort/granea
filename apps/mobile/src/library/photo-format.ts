import type {ReadBytes} from './capture-date';

/** Formats that keep their original bytes. Skia cannot decode HEIC on every device, so the rest become JPEG. */
export const storedExtension=({name,uri}:{name?:string;uri:string})=>{
 const extension=(name??uri).split('?')[0]?.match(/\.(jpe?g|png|webp|heic|heif)$/i)?.[1]?.toLowerCase()??'jpg';
 return {extension,keepsBytes:/^(jpe?g|png|webp)$/.test(extension)};
};

/**
 * Tells whether a decoder can shrink the photo while it reads it. A progressive JPEG keeps the coefficients of
 * every pixel until the end, and other formats may need the whole bitmap. The content decides, because names lie.
 */
export async function isSequentialJpeg(read:ReadBytes){
 const start=await read(0,2);
 if(start[0]!==0xFF||start[1]!==0xD8)return false;
 let at=2;
 for(let segment=0;segment<256;segment++){
  const [mark,kind=0,high=0,low=0]=await read(at,4);
  if(mark!==0xFF)return false;
  if(kind===0xFF){at++;continue;}
  if(kind===0xC0||kind===0xC1)return true;
  const frame=kind>=0xC2&&kind<=0xCF&&kind!==0xC4&&kind!==0xC8&&kind!==0xCC;
  if(frame||kind===0xD9||kind===0xDA)return false;
  at+=2+high*256+low;
 }
 return false;
}
