// Spanish QA library with the bundled Retrato.jpg, unedited. Works in airplane mode and leaves the photo unedited.
// Two long painted masks must still be drawn after a cold start, and while a slider moves.
import assert from 'node:assert/strict';
import {appId,find,openPhoto,run,snapshot,tap,wait} from './device.mjs';
import {disposeScreens,screen} from './screen.mjs';

const strokes=24;
function photo(){
 const {width,height,pixels}=screen();
 // The middle of the area above the panel holds only the photo.
 const levels=[];
 for(let y=Math.round(height*.15);y<height*.4;y++)for(let x=Math.round(width*.35);x<width*.65;x++)levels.push(pixels[(y*width+x)*4+1]);
 return levels;
}
const difference=(a,b)=>a.reduce((sum,value,index)=>sum+Math.abs(value-b[index]),0)/a.length;
const has=label=>snapshot().some(node=>node.label===label);

async function paint(row){
 const {x,y,width,height}=(await find('Pinta sobre la foto para añadir a la máscara.')).rect;
 for(let i=0;i<strokes;i++){
  const line=String(Math.round(y+height*(row+i*.005)));
  run('swipe',String(Math.round(x+width*.3)),line,String(Math.round(x+width*.7)),line);
 }
}
const slider=name=>snapshot().filter(node=>node.label===name&&node.enabled).at(-1);
async function drag(name,to){
 // A drag on a slider does not scroll the panel, so each scroll starts on the name above one.
 for(let tries=0;tries<8&&!slider(name);tries++){
  const {x,y,width,height}=snapshot().find(node=>node.label?.startsWith('Restablecer ')).rect;
  const left=String(Math.round(x+width/2)),top=Math.round(y+height/2);
  run('swipe',left,String(top),left,String(top-height*4));
  await wait(800);
 }
 const target=slider(name);
 assert.ok(target,'Expected slider: '+name);
 const {x,y,width,height}=target.rect,row=String(Math.round(y+height/2));
 run('swipe',String(Math.round(x+width*.5)),row,String(Math.round(x+width*to)),row);
 await wait(1500);
}
async function openMasks(){
 await tap('Efectos');
 await tap('Máscaras');
}

try{
 await openPhoto('Retrato.jpg');
 if(has('Cancelar ajustes'))await tap('Cancelar ajustes');
 await wait(1500);
 const before=photo();
 await openMasks();
 for(const row of [.25,.45]){
  if(!has('Pintar a mano'))await tap('Añadir máscara');
  await tap('Pintar a mano');
  await paint(row);
  await drag('Exposición',.95);
 }
 await tap('Aplicar ajustes');
 await find('Ver original');
 await wait(1500);
 const masked=photo();
 assert.ok(difference(before,masked)>3,'The masks did not change the photo');

 // After a cold start every stroke is replayed. The photo once stayed without its masks.
 run('close',appId);
 run('open',appId);
 await openPhoto('Retrato.jpg');
 if(has('Cancelar ajustes'))await tap('Cancelar ajustes');
 // Replaying 48 strokes can take a minute or more on a slow phone.
 const end=Date.now()+180000;
 while(difference(masked,photo())>=1){
  assert.ok(Date.now()<end,'The masks are missing after reopening the photo');
  await wait(1000);
 }
 await openMasks();
 await drag('Exposición',.05);
 assert.ok(difference(before,photo())>1,'The masks disappeared after moving a slider');
 await tap('Cancelar ajustes');
 await tap('Deshacer');
 await wait(1500);
 assert.ok(difference(before,photo())<1,'Undo did not restore the photo');
 await tap('Volver');
 await find('Continuar');
}finally{disposeScreens();}
console.log('Two long painted masks survived a cold start and a slider');
