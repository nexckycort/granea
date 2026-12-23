// Spanish sample roll. Never press the destructive action.
import {find,run,tap} from './device.mjs';
await tap('Seleccionar fotos');
// One photo is removed at once and offers undo. Only several photos ask first.
await tap('Costa.jpg');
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
