// Spanish QA build with a large portrait named Retrato.jpg. Use a slow device so Back arrives during export.
import {find,openPhoto,run,tap} from './device.mjs';

await openPhoto('Retrato.jpg');
await tap('Laboratorio');
await tap('Recorte y fondos');
await tap('Sujeto');
await find('Crear copia');
await tap('Crear copia');
await find('Creando el PNG. Vuelve atrás para cancelar.');
run('back');
// Successful delivery closes this panel. Cancellation must leave it ready for another attempt.
await find('Crear copia');
await find('Guardar PNG');
run('back');
await find('Exportar');
