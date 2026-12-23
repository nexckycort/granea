// Spanish QA device with a sample image. Leave the library untouched.
import {find,findStill,run,tap} from './device.mjs';
await tap('Continuar');
await tap('Laboratorio');
await tap('Puntos de control');
const {x,y,width,height}=(await findStill('Colocar punto en la foto')).rect;
for(const fraction of [.25,.75]){
 run('press',String(Math.round(x+width*fraction)),String(Math.round(y+height/2)));
 if(fraction===.25)await tap('Añadir punto');
}
await find('Punto 2',true);
await tap('Punto 1');
await find('Punto 1',true);
// Dragging a point must not scroll the page under it.
const point=await find('Colocar punto en la foto');
const place=(fx,fy)=>[String(Math.round(point.rect.x+point.rect.width*fx)),String(Math.round(point.rect.y+point.rect.height*fy))];
run('swipe',...place(.25,.5),...place(.6,.8));
const after=await find('Colocar punto en la foto');
if(after.rect.y!==point.rect.y)throw Error('The page scrolled with the point');
run('back');
await tap('Descartar');
await find('Laboratorio');
await tap('Volver');
await find('Continuar');
