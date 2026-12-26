// Creates a photo in the QA library. Use a non-private scene and single-shot mode.
import {find,tap,run} from './device.mjs';
await tap('Cámara');
await tap('Capturar foto');
// The photo develops behind the viewfinder, which stays open.
await find('Abrir última foto');
await tap('Fotos tomadas');
await find('Captura 1');
await tap('Captura 1');
await find('Exportar');
await tap('Volver');
await find('Captura 1');
run('back');
await find('Capturar foto');
await tap('Volver');
await find('Continuar');
console.log('Capture, editor and return to active camera passed');
