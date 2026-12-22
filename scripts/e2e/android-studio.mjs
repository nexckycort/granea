// Spanish QA library with at least one sample image. Leave its edits unchanged.
import {find,run,tap} from './device.mjs';
await tap('Continuar');
for(const [tool,control] of [
 ['Cuarto oscuro','Aplicar revelado'],
 ['Análisis de color','Luz automática'],
 ['Estudio creativo','Guardar copia · 2048 px máx.'],
 ['Recorte y fondos','Refinar'],
 ['Retoque con pincel','Corrector'],
]){
 await tap('Laboratorio');
 await tap(tool);
 await find(control);
 run('back');
 await find('Laboratorio');
}
await tap('Volver');
await find('Continuar');
await tap('Herramientas');
await tap('Recuerdos');
await find('Hoja de contactos');
run('back');
await tap('Fotos');
await find('Continuar');
