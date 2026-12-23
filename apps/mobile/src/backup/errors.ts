import type {Language,Translate} from '../i18n/copy';
import {isObject} from '../lib/validate';
import {BackupProblem,damaged} from './manifest';

export class SpaceProblem extends Error{
 constructor(readonly needed:number,readonly free:number){super('No hay espacio suficiente en el dispositivo.');}
}

export function formatBytes(bytes:number,language:Language){
 const units=['KB','MB','GB'];
 let value=Math.max(0,bytes)/1000,unit=0;
 while(value>=999.5&&unit<units.length-1){value/=1000;unit++;}
 const digits=value>=100||unit===0?0:1;
 return value.toFixed(digits).replace('.',language==='es'?',':'.')+' '+units[unit];
}

/** Codes shared by the Swift and Kotlin sides of `modules/granea-backup`. */
const messages:Readonly<Record<string,string>>={
 ERR_BACKUP_FORMAT:'Este archivo no es una copia de seguridad de Granea.',
 ERR_BACKUP_DAMAGED:damaged,
 ERR_BACKUP_CHANGED:'Un archivo cambió durante el proceso. Inténtalo de nuevo.',
 ERR_BACKUP_SPACE:'No hay espacio suficiente en el dispositivo.',
 ERR_BACKUP_ACCESS:'No se pudo leer o escribir el archivo. Comprueba que siga disponible e inténtalo de nuevo.',
 ERR_BACKUP_PICKER:'No se pudo abrir el selector de archivos.',
};
export class Cancelled extends Error{readonly code='ERR_BACKUP_CANCELLED';}
export const isCancelled=(error:unknown)=>isObject(error)&&error.code==='ERR_BACKUP_CANCELLED';

/** Native errors carry technical text, so only the code decides what the user reads. */
export function backupErrorMessage(error:unknown,t:Translate,language:Language){
 if(error instanceof SpaceProblem)return t('No hay espacio suficiente. Se necesitan {needed} y hay {free} libres.',{needed:formatBytes(error.needed,language),free:formatBytes(error.free,language)});
 if(error instanceof BackupProblem)return t(error.message);
 const code=isObject(error)?error.code:undefined;
 return t(typeof code==='string'&&Object.hasOwn(messages,code)?messages[code]!:'No se pudo completar la operación. Tu biblioteca no ha cambiado.');
}
