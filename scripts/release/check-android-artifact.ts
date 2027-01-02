/**
 * Inspects a built Android release artifact (APK or AAB) and fails when it could send data to unapproved hosts:
 *
 *   bun scripts/release/check-android-artifact.ts apps/mobile/android/app/build/outputs/apk/release/app-release.apk
 *
 * Granea connects to Nexo and EAS Update. MediaPipe Tasks reports usage metrics to Google in two ways: its Java logger
 * uploads through Google's datatransport libraries, and from 1.2.0 its native library carries a
 * Clearcut client of its own. The build leaves datatransport out. The native client cannot be
 * removed, so it is in the app. It posts through HttpURLConnection, and what keeps it from sending
 * anything is a network security configuration that trusts no certificate for any host outside the allowlist.
 * This check proves on the artifact that the configuration is there, that the Java uploader is absent,
 * and that the native client is nowhere but in the one library known to carry it. The artifact is the only place where a dependency upgrade that changes this would show.
 */
import {mkdtempSync,readdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const transportPackage='Lcom/google/android/datatransport/';
/** Granea's own no-op stand-ins for the entry points MediaPipe links against. R8 usually removes them. */
const standIns=new Set(['Encoding','Event','Transformer','Transport','TransportFactory','cct/CCTDestination','runtime/Destination','runtime/TransportRuntime'].map(name=>transportPackage+name+';'));
/**
 * Present in the datatransport uploader even when R8 renames its classes: the two halves of its
 * obfuscated endpoint URL, the endpoint itself, and the names of its backend classes.
 */
const uploaderStrings=['hts/frbslgiggolai.o/0clgbthfra=snpoo','tp:/ieaeogn.ogepscmvc/o/ac?omtjo_rt3','firebaselogging.googleapis.com','CctBackendFactory','CctTransportBackend'];
/** The endpoint and the class of the Clearcut client that MediaPipe's native library embeds from 1.2.0 on. */
const nativeUploaderStrings=['play.googleapis.com/log','PortableClearcutUploader'];
/**
 * The only files allowed to contain the strings above. MediaPipe 1.5.0 links the Clearcut client into
 * `libmediapipe_tasks_jni.so`, and it cannot be excluded or switched off. It cannot complete a
 * connection because of the network configuration checked below. Do not add a library here
 * without confirming where its uploader comes from and that nothing else in the app could carry it.
 */
const nativeUploaderAllowed=['libmediapipe_tasks_jni.so'];
const forbiddenManifestStrings=['android.permission.ACCESS_NETWORK_STATE','com.google.android.datatransport'];
/** The hosts release builds may reach. The same list as in plugins/with-release-network.cjs. */
const allowedHosts=['assets.eascdn.net','nexo.evuo.cc','u.expo.dev'].join();
const requiredClasses=['Lcom/google/mediapipe/framework/Graph;'];
// `libmediapipe_tasks_jni.so` links against `libLiteRt.so` since 1.5.0 and fails to load without it.
const requiredFiles=['libmediapipe_tasks_jni.so','libLiteRt.so','assets/face_landmarker.task','assets/subject.tflite'];

/** Descriptors of the classes a dex file defines. References to classes defined elsewhere are not included. */
export function definedClasses(dex:Uint8Array):string[]{
 const view=new DataView(dex.buffer,dex.byteOffset,dex.byteLength);
 if(dex.length<0x70||new TextDecoder().decode(dex.subarray(0,3))!=='dex')throw new Error('Not a dex file.');
 const u32=(offset:number)=>view.getUint32(offset,true);
 const stringIds=u32(0x3c),typeIds=u32(0x44),classCount=u32(0x60),classDefs=u32(0x64);
 const classes:string[]=[];
 for(let index=0;index<classCount;index++){
  let offset=u32(stringIds+u32(typeIds+u32(classDefs+index*32)*4)*4);
  // The string starts with its length as a ULEB128 number and ends with a zero byte.
  while(dex[offset]!&0x80)offset++;
  offset++;
  const end=dex.indexOf(0,offset);
  if(end<0)throw new Error('Truncated dex class descriptor.');
  classes.push(new TextDecoder().decode(dex.subarray(offset,end)));
 }
 return classes;
}

const contains=(bytes:Uint8Array,text:string)=>{
 const buffer=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 // Binary manifests store strings as UTF-8 or UTF-16.
 return buffer.includes(text)||buffer.includes(Buffer.from(text,'utf16le'));
};

export type Artifact={manifest:Uint8Array;dex:Uint8Array[];files:string[];libraries:{name:string;bytes:Uint8Array}[];networkConfigs:Uint8Array[]};

/** Every host a compiled network configuration names. Compiled XML keeps its strings as UTF-8 or UTF-16. */
function namedHosts(config:Uint8Array){
 const bytes=Buffer.from(config);
 // Two UTF-16 readings, because a string can start on an odd byte.
 const texts=[bytes.toString('latin1'),bytes.toString('utf16le'),bytes.subarray(1).toString('utf16le')];
 return [...new Set(texts.flatMap(text=>text.match(/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/g)??[]))];
}

/** Reasons the artifact must not ship. Empty when it can only reach approved hosts and still has face detection. */
export function artifactProblems({manifest,dex,files,libraries,networkConfigs}:Artifact):string[]{
 const problems:string[]=[];
 for(const text of forbiddenManifestStrings)if(contains(manifest,text))problems.push('The manifest contains '+text+'.');
 if(!contains(manifest,'networkSecurityConfig'))problems.push('The manifest has no network security configuration.');
 const [config,...others]=networkConfigs;
 if(!config||others.length)problems.push('Expected one network security configuration and found '+networkConfigs.length+'.');
 else{
  const hosts=namedHosts(config);
  if(hosts.sort((a,b)=>a.localeCompare(b)).join()!==allowedHosts)problems.push('The network security configuration must name only '+allowedHosts+', and it names '+(hosts.join(', ')||'nothing')+'.');
  if(!contains(config,'base-config')||!contains(config,'trust-anchors'))problems.push('The network security configuration does not restrict other hosts.');
 }
 const classes=new Set(dex.flatMap(definedClasses));
 for(const name of classes)if(name.startsWith(transportPackage)&&!standIns.has(name))problems.push('The metrics uploader class '+name+' is in the app.');
 for(const text of uploaderStrings)if(dex.some(file=>contains(file,text)))problems.push('The app code contains the metrics uploader string "'+text+'".');
 for(const text of nativeUploaderStrings)if(dex.some(file=>contains(file,text)))problems.push('The app code contains the metrics uploader string "'+text+'".');
 for(const {name,bytes} of libraries){
  if(nativeUploaderAllowed.some(allowed=>name.endsWith('/'+allowed)))continue;
  for(const text of nativeUploaderStrings)if(contains(bytes,text))problems.push('The native library '+name+' contains the metrics uploader string "'+text+'".');
 }
 for(const name of requiredClasses)if(!classes.has(name))problems.push('MediaPipe face detection is missing: no class '+name+'.');
 for(const name of requiredFiles)if(!files.some(file=>file===name||file.endsWith('/'+name)))problems.push('MediaPipe face detection is missing: no file '+name+'.');
 for(const file of files){
  if(!file.endsWith('/libmediapipe_tasks_jni.so'))continue;
  const runtime=file.slice(0,file.lastIndexOf('/')+1)+'libLiteRt.so';
  if(!files.includes(runtime)&&files.some(path=>path.endsWith('/libLiteRt.so')))problems.push('Missing LiteRT for '+file+'.');
 }
 return problems;
}

function unzip(args:string[]){
 const result=Bun.spawnSync(['unzip',...args],{stdout:'pipe',stderr:'pipe'});
 if(result.exitCode!==0)throw new Error('unzip '+args.join(' ')+' failed: '+result.stderr.toString());
 return new Uint8Array(result.stdout);
}

/** Release builds shorten resource names, so the configuration is found by its content. */
function networkConfigsOf(path:string){
 const folder=mkdtempSync(join(tmpdir(),'granea-artifact-'));
 try{
  unzip(['-q',path,'*.xml','-d',folder]);
  return readdirSync(folder,{recursive:true,encoding:'utf8'}).filter(name=>name.endsWith('.xml')&&/(^|\/)res\//.test(name))
   .map(name=>new Uint8Array(readFileSync(join(folder,name)))).filter(bytes=>contains(bytes,'network-security-config'));
 }finally{rmSync(folder,{recursive:true,force:true});}
}

/** Reads an APK, or the base module of an AAB. Both are zip files with the same parts under different paths. */
export function readArtifact(path:string):Artifact{
 const files=new TextDecoder().decode(unzip(['-Z1',path])).split('\n').filter(Boolean);
 const manifestName=files.find(file=>file==='AndroidManifest.xml')??files.find(file=>file==='base/manifest/AndroidManifest.xml');
 const dexNames=files.filter(file=>/^(base\/dex\/)?classes\d*\.dex$/.test(file));
 if(!manifestName||!dexNames.length)throw new Error('No manifest or code found in '+path+'.');
 const libraries=files.filter(file=>/^(base\/)?lib\/.+\.so$/.test(file)).map(name=>({name,bytes:unzip(['-p',path,name])}));
 return {files,libraries,networkConfigs:networkConfigsOf(path),manifest:unzip(['-p',path,manifestName]),dex:dexNames.map(name=>unzip(['-p',path,name]))};
}

if(import.meta.main){
 const path=process.argv[2];
 if(!path){
  console.error('Usage: bun scripts/release/check-android-artifact.ts <release .apk or .aab>');
  process.exit(2);
 }
 const problems=artifactProblems(readArtifact(path));
 for(const problem of problems)console.error('✗ '+problem);
 if(problems.length)process.exit(1);
 console.log('✓ '+path+' can only reach '+allowedHosts+', has no Java metrics uploader, no Clearcut client outside '+nativeUploaderAllowed.join(', ')+', and includes MediaPipe face detection.');
}
