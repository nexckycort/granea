// Spanish QA library with Pared.png, 120x90, top 45% RGB(120,125,130), rest RGB(60,95,40).
import {openPhoto,find,tap,run} from './device.mjs';
await openPhoto('Pared.png');
await tap('Laboratorio');
await tap('Recorte y fondos');
await tap('Cielo');
await find('Revisa el cielo en Refinar. Las paredes y los fondos lisos pueden confundirse con el cielo.');
await tap('Refinar');
run('back');
await find('Laboratorio');
await tap('Volver');
await find('Continuar');
