import {find,tap,run,snapshot,wait} from './device.mjs';

await tap('Cámara');
await find('Capturar foto');
async function guides(){
 await tap('Ajustes de cámara');
 await tap('Disparo');
 await find('Cerrar');
 for(let i=0;i<3;i++){
  if(snapshot().some(n=>n.label==='Ojo de pez'))return;
  run('swipe','550','1740','550','560');
 }
 throw new Error('Camera guides not reachable');
}
await guides();
const changes=[];
for(const label of ['Nivel','Cuadrícula','Ojo de pez']){
 if((await find(label)).checked)continue;
 await tap(label);
 await find(label,true);
 changes.push(label);
}
await tap('Cerrar');
await find('Capturar foto');
// Exercise sustained preview before requesting another UI worklet.
await wait(90000);
await guides();
await tap('Nivel');
await tap('Nivel');
await find('Nivel',true);
for(const label of changes)await tap(label);
await tap('Cerrar');
await find('Capturar foto');
await tap('Volver');
await find('Continuar');
console.log('Level, grid and fisheye survived sustained preview');
