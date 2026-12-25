import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {decode,Skia} from '../fixtures/retouch-skia';
import {renderPhoto} from '../fixtures/photo-render';
import {filmForPhoto} from '../../src/film/stock-layers';
import {filmIds} from '../../src/film/stocks';
import {cameraEdit} from '../../src/camera/analog-camera';
import type {EffectLayer} from '../../src/layers/layers';

// Renders photos with every film on the desktop, through the stages of the app, to judge them without a device:
// bun tests/tools/render-films.ts output-folder [short side] photo.jpg...
const [output,side,...photos]=process.argv.slice(2);
if(!output||!photos.length)throw new Error('Usage: render-films.ts output-folder short-side photo...');
await mkdir(output,{recursive:true});
let count=0;
const only=process.env.FILMS?.split(',');
for(const photo of photos){
 const image=decode(new Uint8Array(await Bun.file(photo).arrayBuffer()));
 const scale=Number(side)/Math.min(image.width(),image.height());
 const width=Math.round(image.width()*scale),height=Math.round(image.height()*scale);
 const save=async(name:string,layers:EffectLayer[])=>{
  const {data}=renderPhoto(image,{layers},width,height);
  const result=Skia.Image.MakeImage({width,height,colorType:4,alphaType:1},Skia.Data.fromBytes(data),width*4)!;
  await writeFile(join(output,(photo.split('/').at(-1)??'').replace(/\.\w+$/,'')+'-'+name+'.png'),result.encodeToBytes());
 };
 await save('0-Original',[]);
 for(const [index,film] of filmIds.entries())if(!only||only.includes(film))await save(`${index+1}-${film}`,process.env.CAMERA
  ?cameraEdit({profile:'field',film,seed:50,exposure:0,temperature:0}).layers!:filmForPhoto(film,()=>String(count++)));
}
