// Spanish QA phone. Changes the language inside Granea, reopens the app, and leaves it on Sistema.
import {appId,find,run,tap} from './device.mjs';

await tap('Configuración');
await tap('Preferencias');
await tap('English');
await find('Show photo information');
await find('English',true);

// The choice outlives the process.
run('close',appId);
run('open',appId);
await tap('Settings');
await tap('Preferences');
await find('English',true);
await tap('System');
await find('Mostrar información de la foto');
await find('Sistema',true);
run('back');
run('back');
console.log('The language changes inside Granea and is kept after reopening');
