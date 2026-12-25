// Creates a photo in the QA library. Use a non-private scene and single-shot mode.
import {find,tap} from './device.mjs';
await tap('Cámara');
await tap('Capturar foto');
// The photo develops behind the viewfinder, which stays open.
await tap('Abrir última foto');
await find('Exportar');
await tap('Volver');
await find('Capturar foto');
await tap('Fotos');
await find('Continuar');
console.log('Capture, editor and return to active camera passed');
