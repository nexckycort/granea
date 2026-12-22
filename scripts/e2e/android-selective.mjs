// Spanish QA device with a sample image. Leave the library untouched.
import {find,run,tap} from './device.mjs';
await tap('Continuar');
await tap('Laboratorio');
await tap('Puntos de control');
const {x,y,width,height}=(await find('Colocar punto en la foto')).rect;
for(const fraction of [.25,.75]){
 run('press',String(Math.round(x+width*fraction)),String(Math.round(y+height/2)));
 if(fraction===.25)await tap('Añadir punto');
}
await find('Punto 2',true);
await tap('Punto 1');
await find('Punto 1',true);
run('back');
await find('Laboratorio');
await tap('Volver');
await find('Continuar');
