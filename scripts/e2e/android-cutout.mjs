// Runs on the starter library, which includes Portrait.jpg. Works in airplane mode.
import {openPhoto,find,snapshot,tap,run} from './device.mjs';
const model='Selección con un modelo que funciona en tu dispositivo, sin conexión. Revisa el pelo fino, las transparencias y los bordes con poco contraste.';
const missing=label=>{if(snapshot().some(n=>n.label===label))throw new Error('Unexpected: '+label);};

await find('Continuar');
await openPhoto(snapshot().some(n=>n.label==='Retrato.jpg')?'Retrato.jpg':'Portrait.jpg');
await tap('Laboratorio');
await tap('Recorte y fondos');
// The caption names the model only when its mask was used, so it also proves the native scan ran.
for(const target of ['Sujeto','Cabello','Cielo']){
 await tap(target);
 await find(target,true);
 await find(model);
 missing('Resultado dudoso. Revísalo y corrígelo en Refinar.');
 await tap('Ver el resultado');
 run('screenshot',`cutout-${target.toLowerCase()}.png`);
 await tap('Ver la máscara');
}
await tap('Cabello');
await tap('Fondo nuevo');
await tap('Transparente');
await tap('1080 px');
await tap('Crear copia');
await find('Volver');
await tap('Volver');
await find('Continuar');
console.log('Person, hair and sky were found on the device and hair was saved as a copy');
