import {spawnSync} from 'node:child_process';

/**
 * Runs face detection inside a release APK on a running Android emulator.
 *
 * R8 and MediaPipe upgrades can produce a build that compiles, passes every unit test, and still
 * rejects every scan, because MediaPipe finds some of its classes by name at runtime. Only the
 * minified app shows it. The face landmarks module scans the bundled sample portrait when the app is
 * started with the extra below and logs one JSON line, which this script waits for.
 */
export const appId='cc.evuo.granea';
export const extra='cc.evuo.granea.faceCheck';
export const tag='GraneaFaceCheck';
/** `FaceMesh.kt` reports the face outline as 36 points. */
const outlinePoints=36;

export type FaceCheck={ok:true;faces:number}|{ok:false;problem:string};

/** Reads the last result line of `adb logcat -v raw -s GraneaFaceCheck`, or `undefined` while there is none. */
export function faceCheckResult(logcat:string):FaceCheck|undefined{
 const line=logcat.split('\n').map(text=>text.trim()).filter(text=>text.startsWith('{')).at(-1);
 if(!line)return;
 let value:unknown;
 try{value=JSON.parse(line);}catch{return {ok:false,problem:'The app logged a result that is not JSON: '+line};}
 if(typeof value!=='object'||value===null)return {ok:false,problem:'The app logged an unexpected result: '+line};
 const result=value as Record<string,unknown>;
 if(typeof result.error==='string')return {ok:false,problem:'Face detection failed in the release build: '+result.error};
 if(typeof result.faces!=='number'||result.faces<1)return {ok:false,problem:'No face was found in the sample portrait.'};
 if(result.outlinePoints!==outlinePoints)return {ok:false,problem:`The face outline has ${String(result.outlinePoints)} points instead of ${outlinePoints}.`};
 return {ok:true,faces:result.faces};
}

/** Emulator serials among the devices `adb devices` lists as ready. Phones are never used. */
export function emulators(devices:string):string[]{
 return devices.split('\n').map(line=>line.trim().split(/\s+/)).filter(([serial,state])=>state==='device'&&serial!.startsWith('emulator-')).map(([serial])=>serial!);
}

function adb(args:string[],serial?:string){
 const result=spawnSync('adb',serial?['-s',serial,...args]:args,{encoding:'utf8'});
 if(result.error)throw new Error('adb could not run: '+result.error.message);
 if(result.status!==0)throw new Error(`adb ${args.join(' ')} failed: ${(result.stderr||result.stdout).trim()}`);
 return result.stdout;
}

function pickEmulator(requested:string|undefined){
 const running=emulators(adb(['devices']));
 if(requested){
  if(!running.includes(requested))throw new Error(`${requested} is not a running emulator. Running: ${running.join(', ')||'none'}.`);
  return requested;
 }
 if(running.length!==1)throw new Error(`Expected one running emulator and found ${running.length}. Pass --serial emulator-<port>.`);
 return running[0]!;
}

export function faceCheckArgs(args:string[]){
 const flag=args.indexOf('--serial');
 const requested=flag<0?undefined:args[flag+1];
 const apk=args.find((arg,index)=>!arg.startsWith('--')&&(flag<0||index!==flag+1));
 if(!apk||(flag>=0&&!requested))return;
 return {apk,requested};
}

if(import.meta.main){
 const options=faceCheckArgs(process.argv.slice(2));
 if(!options){
  console.error('Usage: bun scripts/release/check-face-detection.ts <release .apk> [--serial emulator-<port>]');
  process.exit(2);
 }
 try{
  const {apk,requested}=options;
  const serial=pickEmulator(requested);
  adb(['install','-r',apk],serial);
  adb(['shell','am','force-stop',appId],serial);
  adb(['logcat','-c'],serial);
  adb(['shell','am','start','-n',`${appId}/.MainActivity`,'--ez',extra,'true'],serial);
  // The first scan loads the model. Slow emulators need most of a minute to start the app and run it.
  const deadline=Date.now()+120_000;
  let result:FaceCheck|undefined;
  while(!result&&Date.now()<deadline){
   await Bun.sleep(2000);
   result=faceCheckResult(adb(['logcat','-d','-v','raw','-s',`${tag}:I`],serial));
  }
  adb(['shell','am','force-stop',appId],serial);
  if(!result)throw new Error('The app logged no detection result in two minutes. It may have crashed at start, or the build lacks the check.');
  if(!result.ok)throw new Error(result.problem);
  console.log(`✓ ${apk} found ${result.faces} face in the sample portrait on ${serial}.`);
 }catch(error){
  console.error('✗ '+(error instanceof Error?error.message:String(error)));
  process.exit(1);
 }
}
