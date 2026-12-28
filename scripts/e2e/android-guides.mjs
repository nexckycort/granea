// Spanish QA camera, composition guide initially off.
import {find,tap,wait} from './device.mjs';

await tap('Cámara');
await find('Capturar foto');
async function open(section){
 await tap('Ajustes de cámara');
 await tap(section);
 await find('Cerrar');
}
async function close(){
 await tap('Cerrar');
 await wait(500);
 await find('Capturar foto');
}
const both='Líneas de cuadrícula y nivel';
await open('Opciones avanzadas');
await tap('Desactivado');
await find('Solo líneas de cuadrícula',true);
await tap('Solo nivel');
await find('Solo nivel',true);
await tap(both);
await find(both,true);
await close();
// Exercise sustained preview before requesting another UI worklet.
await wait(90000);
await open('Opciones avanzadas');
await tap('Activado');
await tap('Desactivado');
await find(both,true);
await tap('Solo líneas de cuadrícula');
await tap('Activado');
await close();
await tap('Volver');
await find('Continuar');
console.log('Level and grid survived sustained preview');
