import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {run} from './device.mjs';

const mobile=createRequire(new URL('../../apps/mobile/package.json',import.meta.url));
const wasm=path.dirname(mobile.resolve('canvaskit-wasm'));
const CK=await mobile('canvaskit-wasm')({locateFile:file=>path.join(wasm,file)});
const dir=mkdtempSync(path.join(tmpdir(),'granea-e2e-'));
const file=path.join(dir,'screen.png');

export const disposeScreens=()=>rmSync(dir,{recursive:true,force:true});
export function screen(){
 run('screenshot',file);
 const image=CK.MakeImageFromEncoded(readFileSync(file));
 try{
  const width=image.width(),height=image.height();
  const pixels=image.readPixels(0,0,{width,height,colorType:CK.ColorType.RGBA_8888,alphaType:CK.AlphaType.Unpremul,colorSpace:CK.ColorSpace.SRGB});
  return {width,height,pixels};
 }finally{image.delete();}
}
