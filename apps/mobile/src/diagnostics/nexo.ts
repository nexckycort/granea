import {createNexo} from '@nexckycort/nexo';
import {reportNativeCrash} from '@nexckycort/nexo/react-native';
import {isEmbeddedLaunch,updateId,runtimeVersion,channel} from 'expo-updates';
import Constants from 'expo-constants';
import {Directory,File,Paths} from 'expo-file-system';
import {Platform} from 'react-native';
import {sendErrorsTo} from '../lib/report-error';
import {watchFlags} from './flag-freshness';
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
const disabled=()=>fileAt('error-reports-disabled');

function savedChoice(){
 try{
  if(disabled().exists)return false;
  const file=preference();
  return !file.exists||file.textSync().trim()==='on';
 }
 // Without a readable choice, nothing is sent.
 catch{return false;}
}

/** Without a key, as in development and in other people's builds, it makes no requests and stores nothing. */
const publicKey=process.env.EXPO_PUBLIC_NEXO_KEY as string|undefined;

const flags=watchFlags();

export const nexo=createNexo({
 endpoint,
 publicKey,
 app:{
  version:Constants.expoConfig?.version,platform:Platform.OS,
  buildNumber:Platform.OS==='ios'?Constants.expoConfig?.ios?.buildNumber:Constants.expoConfig?.android?.versionCode?.toString(),
  updateId:isEmbeddedLaunch?null:updateId,runtimeVersion,channel,
 },
 device:{
  osVersion:String(Platform.Version),
  ...(Platform.OS==='android'&&{manufacturer:Platform.constants.Manufacturer,model:Platform.constants.Model}),
 },
 storage:createKeyFiles(fileAt),
 reportErrors:publicKey?savedChoice():false,
 // Measure adoption per installation, independently of error reporting.
 anonymousId:true,
 refreshIntervalMs:0,
 fetch:async(input,init)=>flags.passing(input,await fetch(input,typeof input==='string'&&typeof init?.body==='string'?{...init,body:scrubBody(input,init.body)}:init)),
});

// Reads and deletes the crash of the previous run. With reports off it is deleted without being sent.
reportNativeCrash(nexo);

/** For returns to the foreground, which also follow every picker, share sheet and permission dialog. */
export function refreshStaleFlags(){
 if(flags.stale())void nexo.refresh();
}

sendErrorsTo((error,area)=>nexo.captureException(error,{tags:{area}}));

export function setErrorReports(enabled:boolean){
 // Stop immediately, but only enable reporting after the choice is durable.
 if(!enabled)nexo.setErrorReporting(false);
 const file=preference();
 try{file.writeSync(enabled?'on':'off');}
 catch(error){
  if(enabled)throw error;
  // A full disk can still have room for an empty file. Never truncate an existing opt-out.
  const marker=disabled();
  if(!marker.exists)marker.create();
 }
 if(enabled){
  const marker=disabled();
  if(marker.exists)marker.delete();
  nexo.setErrorReporting(true);
 }
}
