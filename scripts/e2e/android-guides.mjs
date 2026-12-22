import {find,tap,run,snapshot,wait} from './device.mjs';

await tap('Cámara');
await find('Capturar foto');
async function guides(){
 await tap('Ajustes de cámara');
 await find('Cerrar');
 for(let i=0;i<3;i++){
  if(snapshot().some(n=>/^(Mostrar|Ocultar) nivel$/.test(n.label)))return;
  run('swipe','550','1740','550','560');
 }
 throw new Error('Camera guides not reachable');
}
await guides();
const changes=[];
for(const [enable,disable] of [['Mostrar nivel','Ocultar nivel'],['Mostrar cuadrícula','Ocultar cuadrícula'],['Ojo de pez','Quitar ojo de pez']]){
 const enabled=snapshot().some(n=>n.label===disable);
 if(enabled)await tap(disable);
 await tap(enable);
 await find(disable);
 if(!enabled)changes.push(disable);
}
await tap('Cerrar');
await find('Capturar foto');
// Exercise sustained preview before requesting another UI worklet.
await wait(90000);
await guides();
await tap('Ocultar nivel');
await tap('Mostrar nivel');
await find('Ocultar nivel');
for(const label of changes)await tap(label);
await tap('Cerrar');
await find('Capturar foto');
await tap('Volver');
await find('Cámara');
console.log('Level, grid and fisheye survived sustained preview');
