// Start at the top of Carrete with at least one sample photo.
import {find,run,tap} from './device.mjs';
for(const label of ['Álbumes','Favoritas','Seleccionar fotos']){
 await find('Continuar');
 await tap(label);
 await find(label==='Seleccionar fotos'?'Cancelar selección':'Recientes');
 run('back');
 await find('Continuar');
 await find('Álbumes');
}
console.log('Android Back returned to Carrete from albums, favorites and batch selection');

// Scope log checks to this QA process. Never print device logs or read other apps' messages.
if(process.env.ANDROID_SERIAL){
 const {execFileSync}=await import('node:child_process');
 const adb=(...args)=>execFileSync('adb',['-s',process.env.ANDROID_SERIAL,...args],{encoding:'utf8'});
 const pid=adb('shell','pidof','-s','cc.evuo.granea').trim();
 const warnings=adb('logcat','-t','1500','--pid='+pid,'-v','raw','-s','ReactNativeJS:W');
 if(/"\.(36|58)" is not a valid number or percentage string/.test(warnings))throw Error('Invalid gradient offset on the camera roll');
}
