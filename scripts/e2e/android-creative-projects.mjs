// Onboarded Spanish QA library with at least one sample photo.
import {find,run,tap} from './device.mjs';
const name='QA'+Date.now();
async function studio(){
 await tap('Laboratorio');
 await tap('Estudio creativo');
 await find('Proyectos');
}
await tap('Continuar');
await studio();
await tap('Texto');
await tap('Añadir texto');
await find('1 · Texto');
await tap('Proyectos');
run('fill','@'+(await find('Nombre del proyecto')).ref,name);
await tap('Guardar proyecto');
await find('Proyectos');
run('back');
await studio();
await tap('Proyectos');
await tap('Duplicar proyecto · '+name);
await find(name+' · Copia');
await tap(name);
await tap('Abrir proyecto');
await find('1 · Texto');
await tap('Proyectos');
async function remove(item){
 await tap('Eliminar proyecto · '+item);
 await tap('Eliminar');
}
await remove(name+' · Copia');
await remove(name);
await find('Guardar proyecto');
run('back');
await find('Proyectos');
run('back');
await find('Laboratorio');
