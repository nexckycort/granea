// Use the bundled portrait on a Spanish test library. Discard the trial edits.
import {openPhoto,openTool,find,tap,wait} from './device.mjs';
await openPhoto('Retrato.jpg');
await openTool('Retoque',80);
await tap('Natural');
await find('Natural',true);
await tap('Labial');
await tap('Tono 2');
await wait(1200);
await find('Tono 2',true);
await tap('Cancelar ajustes');
await tap('Volver');
await find('Cámara');
console.log('Portrait makeup and lipstick survived rendering');
