// Spanish sample roll. Never press the destructive action.
import {find,run,tap} from './device.mjs';
await tap('Seleccionar fotos');

await tap('Costa.jpg');
await tap('Acciones (1)');
await tap('Eliminar de Granea');
await tap('Cancelar');
await find('Eliminar de Granea');
run('back');
await find('Acciones (1)');
await tap('Montaña.jpg');
await tap('Acciones (2)');
for(const method of ['back','cancel']){
  await tap('Eliminar de Granea');
  await find('Eliminar');
  if(method==='back')run('back');
  else await tap('Cancelar');
  await find('Eliminar de Granea');
}
run('back');
await find('Acciones (2)');
await tap('Cancelar selección');
await find('Costa.jpg');
await find('Montaña.jpg');
