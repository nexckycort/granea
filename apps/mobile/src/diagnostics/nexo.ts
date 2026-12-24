import {createNexo} from '@nexckycort/nexo';
import Constants from 'expo-constants';
import {Directory,File,Paths} from 'expo-file-system';
import {Platform} from 'react-native';
import {sendErrorsTo} from '../lib/report-error';
import {createKeyFiles} from './key-files';
import {scrubBody} from './scrub';

/** The only server release builds can reach. `plugins/with-release-network.cjs` allows the same host. */
const endpoint='https://nexo.evuo.cc';

// Pending reports belong to this installation, so this folder stays out of backups on purpose.
const fileAt=(name:string)=>{
 const directory=new Directory(Paths.document,'granea-diagnostics');
 if(!directory.exists)directory.create({intermediates:true,idempotent:true});
 return new File(directory,name);
};
const preference=()=>fileAt('error-reports.txt');

function savedChoice(){
 try{const file=preference();return !file.exists||file.textSync().trim()!=='off';}
 // Without a readable choice, nothing is sent.
 catch{return false;}
}

/** Without a key, as in development and in other people's builds, it makes no requests and stores nothing. */
const publicKey=process.env.EXPO_PUBLIC_NEXO_KEY as string|undefined;

export const nexo=createNexo({
 endpoint,
 publicKey,
 app:{version:Constants.expoConfig?.version,platform:Platform.OS},
 device:{
  osVersion:String(Platform.Version),
  ...(Platform.OS==='android'&&{manufacturer:Platform.constants.Manufacturer,model:Platform.constants.Model}),
 },
 storage:createKeyFiles(fileAt),
 reportErrors:publicKey?savedChoice():false,
 // Granea has no remote flags, so it needs neither an identifier for the installation nor a periodic request.
 anonymousId:false,
 refreshIntervalMs:0,
 fetch:(input,init)=>fetch(input,typeof input==='string'&&typeof init?.body==='string'?{...init,body:scrubBody(input,init.body)}:init),
});

sendErrorsTo((error,area)=>nexo.captureException(error,{tags:{area}}));

export async function setErrorReports(enabled:boolean){
 nexo.setErrorReporting(enabled);
 await preference().write(enabled?'on':'off');
}
