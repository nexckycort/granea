// Use the bundled portrait on a Spanish test library. Leaves the photo unedited.
// The photo must return to its full size each time an adjustment panel closes.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {find,openPhoto,run,tap,wait} from './device.mjs';

const mobile=createRequire(new URL('../../apps/mobile/package.json',import.meta.url));
const wasm=path.dirname(mobile.resolve('canvaskit-wasm'));
const CK=await mobile('canvaskit-wasm')({locateFile:file=>path.join(wasm,file)});
const dir=mkdtempSync(path.join(tmpdir(),'granea-e2e-'));
const file=path.join(dir,'screen.png');

function screen(){
 run('screenshot',file);
 const image=CK.MakeImageFromEncoded(readFileSync(file));
 const width=image.width(),height=image.height();
 const pixels=image.readPixels(0,0,{width,height,colorType:CK.ColorType.RGBA_8888,alphaType:CK.AlphaType.Unpremul,colorSpace:CK.ColorSpace.SRGB});
 image.delete();
 return {width,height,pixels};
}
// Share of the area below the status bar that differs between two captures.
function changed(a,b){
 assert.deepEqual([a.width,a.height],[b.width,b.height]);
 const start=Math.round(a.height*.06)*a.width*4;
 let different=0,total=0;
 for(let i=start;i<a.pixels.length;i+=16,total++)if(Math.abs(a.pixels[i]-b.pixels[i])>24)different++;
 return different/total;
}

const rounds=Number(process.env.ROUNDS??20);
try{
 // The editor opens with the presets panel expanded.
 await openPhoto('Retrato.jpg');
 await tap('Cancelar ajustes');
 await find('Luz');
 await wait(1500);
 const before=screen();
 for(let i=1;i<=rounds;i++){
  await tap('Luz');
  await find('Cancelar ajustes');
  await wait(600);
  if(i===1)assert.ok(changed(before,screen())>.05,'Opening the panel must resize the photo');
  await tap('Cancelar ajustes');
  await find('Luz');
  await wait(900);
  const share=changed(before,screen());
  assert.ok(share<.05,`Photo kept its old size after closing the panel ${i} times (${(share*100).toFixed(1)}% changed)`);
 }
 await tap('Volver');
}finally{rmSync(dir,{recursive:true,force:true});}
console.log(`Photo returned to full size after closing the panel ${rounds} times`);
