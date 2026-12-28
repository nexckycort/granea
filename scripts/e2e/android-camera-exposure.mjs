// Start on Home with a rear camera supporting exposure bias.
import {find,findStill,run,tap,wait} from './device.mjs';

await tap('Cámara');
const shutter=(await findStill('Capturar foto')).rect;
const centerX=String(Math.round(shutter.x+shutter.width/2));
const centerY=Math.round(shutter.y*.45);
run('press',centerX,String(centerY));
// Grab the sun to the right of the ring twice. The focus must stay at the tap.
const sunX=String(Math.round(Number(centerX)+shutter.width*.8));
for(const delta of [-100,100]){
 run('swipe',sunX,String(centerY),sunX,String(centerY+delta),'300');
}
for(const delta of [-100,100]){
 run('swipe',centerX,String(centerY),centerX,String(centerY+delta),'220');
 await find('Capturar foto');
}
// Darken, re-meter at the same point, then repeat after the ring fades.
for(const delay of [0,2300]){
 run('swipe',centerX,String(centerY),centerX,String(centerY+200),'300');
 if(delay)await wait(delay);
 run('press',centerX,String(centerY));
 await find('Capturar foto');
}
await tap('Ajustes de cámara');
await tap('Exposición');
const {x,y,width,height}=(await findStill('Exposición de cámara')).rect;
const row=String(Math.round(y+height/2));
const at=fraction=>String(Math.round(x+width*fraction));
for(const end of [.8,.2,.8,.5]){
 run('swipe',at(.5),row,at(end),row,'350');
 await wait(500);
 await find('Exposición de cámara');
}
await tap('Cerrar');
await find('Capturar foto');
await tap('Volver');
