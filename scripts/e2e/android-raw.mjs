// Spanish QA library. Import a Bayer CR2 or the DNG from make-dng.mjs first. Adds one developed copy.
import assert from 'node:assert/strict';
import {find,run,snapshot,tap} from './device.mjs';

async function openRaw(){
 await tap('Continuar');
 await tap('Laboratorio');
 await tap('Revelado RAW');
 await find('Los cambios se aplican al RAW. La foto original se conserva.');
}
async function slide(name,fraction){
 await find(name);
 // The name is on the text and on the slider, which is the wider of the two.
 const {x,y,width,height}=snapshot().filter(node=>node.label===name).map(node=>node.rect).sort((a,b)=>b.width-a.width)[0];
 run('press',String(Math.round(x+width*fraction)),String(Math.round(y+height/2)));
}
const shows=pattern=>snapshot().some(node=>pattern.test(node.label??''));

// On an empty QA roll, put a single CR2 fixture in the picker's current folder.
if(process.env.CR2_FIXTURE){
 assert.match(process.env.CR2_FIXTURE,/^[^/]+[.]cr2$/i);
 await tap('Importar');
 await tap('Importar RAW');
 await tap(process.env.CR2_FIXTURE);
 await find('Vas a importar 1 foto');
 await tap('Importar');
 await tap('Ver en la biblioteca');
}
await openRaw();
await find('De la cámara');
assert.ok(snapshot().every(node=>node.label!=='Guardar copia'||!node.enabled),'Nothing to save before a change');
await slide('Exposición',.75);
await slide('Temperatura',.3);
await find('Personalizado');
assert.ok(shows(/\+\d\.\d EV/),'Exposure changed');
await tap('Guardar copia');
await find('Exportar');
await tap('Volver');

// The copy keeps the RAW file, with the settings it was developed with.
run('close','cc.evuo.granea');
run('open','cc.evuo.granea');
await openRaw();
await find('Personalizado');
assert.ok(shows(/\+\d\.\d EV/),'Settings survived a restart');
await tap('Restablecer');
await find('De la cámara');
await tap('Cerrar');
await tap('Descartar');
console.log('RAW developed again from the stored negative, saved as a copy and reopened after a restart');
