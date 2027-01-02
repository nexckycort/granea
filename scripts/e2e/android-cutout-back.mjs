// Spanish Android build with the starter portrait visible in the library.
import {find,findStill,openPhoto,run,snapshot,tap} from './device.mjs';

await openPhoto(snapshot().some(n=>n.label==='Retrato.jpg')?'Retrato.jpg':'Portrait.jpg');
async function enter(){
 await tap('Laboratorio');
 await tap('Recorte y fondos');
 await find('Ver el resultado');
}
await enter();
await tap('Refinar');
const {rect}=await findStill('Toca o pinta para corregir la máscara. Pellizca para ampliar.');
run('press',String(Math.round(rect.x+rect.width/2)),String(Math.round(rect.y+rect.height/2)));
await find('Deshacer');
run('back');
await tap('Cancelar');
await find('Refinar',true);
run('back');
await tap('Descartar');
await find('Laboratorio');
await enter();
run('back');
await find('Laboratorio');
