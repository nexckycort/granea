// Spanish QA library. Exercise border selection and automatic detection without saving changes.
import {find,run,tap} from './device.mjs';
await tap('Continuar');
await tap('Laboratorio');
await tap('Escáner de negativos');
await find('Aplicar positivo');
await tap('Muestrear borde');
await find('Ver positivo');
await tap('Detectar base automáticamente');
await find('Aplicar positivo');
run('back');
await find('Laboratorio');
await tap('Volver');
await find('Continuar');
