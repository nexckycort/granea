// Use the bundled portrait on a Spanish test library. Leaves the photo unedited.
// Dragging each slider must change the photo, and canceling must bring it back.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {find,openPhoto,run,snapshot,tap,wait} from './device.mjs';

const mobile=createRequire(new URL('../../apps/mobile/package.json',import.meta.url));
const wasm=path.dirname(mobile.resolve('canvaskit-wasm'));
const CK=await mobile('canvaskit-wasm')({locateFile:file=>path.join(wasm,file)});
const dir=mkdtempSync(path.join(tmpdir(),'granea-e2e-'));
const file=path.join(dir,'screen.png');

function photo(){
 run('screenshot',file);
 const image=CK.MakeImageFromEncoded(readFileSync(file));
 const width=image.width(),height=image.height();
 const pixels=image.readPixels(0,0,{width,height,colorType:CK.ColorType.RGBA_8888,alphaType:CK.AlphaType.Unpremul,colorSpace:CK.ColorSpace.SRGB});
 image.delete();
 // The middle of the area above the panel holds only the photo.
 const levels=[];
 for(let y=Math.round(height*.15);y<height*.4;y++)for(let x=Math.round(width*.35);x<width*.65;x++)levels.push(pixels[(y*width+x)*4+1]);
 return levels;
}
const difference=(a,b)=>a.reduce((sum,value,index)=>sum+Math.abs(value-b[index]),0)/a.length;

// The name above a slider can carry the same label, and the slider comes after it.
const slider=name=>snapshot().filter(node=>node.label===name&&node.enabled).at(-1);
async function drag(name,from,to){
 // Lower sliders start below the fold on small phones.
 for(let i=0;i<4&&!slider(name);i++){
  const {x,y,height}=(slider('Nitidez')??await find('Quitar neblina')).rect;
  const left=String(Math.round(x+4));
  run('swipe',left,String(Math.round(y+height/2)),left,String(Math.round(y-height)));
  await wait(400);
 }
 const target=slider(name);
 assert.ok(target,'Expected slider: '+name);
 const {x,y,width,height}=target.rect;
 const row=String(Math.round(y+height/2));
 run('swipe',String(Math.round(x+width*from)),row,String(Math.round(x+width*to)),row);
 await wait(1500);
}

try{
 await openPhoto('Retrato.jpg');
 await tap('Cancelar ajustes');
 await tap('Efectos');
 await find('Quitar neblina');
 await wait(1500);
 const before=photo();
 assert.ok(difference(before,photo())<.5,'The photo must be still before the test');
 await drag('Quitar neblina',.5,.95);
 const clear=photo();
 assert.ok(difference(before,clear)>3,'Dehaze did not change the photo');
 await tap('Deshacer');
 await wait(1200);
 assert.ok(difference(before,photo())<1,'Undo did not restore the photo');
 await drag('Reducir ruido',.05,.95);
 assert.ok(difference(before,photo())>.2,'Noise reduction did not change the photo');
 await tap('Cancelar ajustes');
 await tap('Efectos');
 await wait(1500);
 assert.ok(difference(before,photo())<1,'Canceling did not restore the photo');
 await tap('Cancelar ajustes');
 await tap('Volver');
 await find('Cámara');
}finally{rmSync(dir,{recursive:true,force:true});}
console.log('Dehaze and noise reduction changed the photo, and undo and cancel restored it');
