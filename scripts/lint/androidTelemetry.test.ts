import {expect,test} from 'bun:test';
import {spawnSync} from 'node:child_process';
import {readdirSync,readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {artifactProblems,definedClasses} from '../release/check-android-artifact.ts';

const root=join(import.meta.dir,'../..');
const mobile=join(root,'apps/mobile');
const faceModule='apps/mobile/modules/granea-face-landmarks/android';
const standIns=faceModule+'/src/main/java/com/google/android/datatransport';
const require=createRequire(import.meta.url);

test('release builds remove overlay permission and the metrics scheduler from the manifest',()=>{
 const plugin=require(join(mobile,'plugins/with-release-permissions.cjs')) as {releaseManifest:string};
 const removed=[...plugin.releaseManifest.matchAll(/<([\w-]+) android:name="([^"]+)" tools:node="remove"\/>/g)].map(match=>match[1]+' '+match[2]);
 expect(removed).toEqual([
  'uses-permission android.permission.SYSTEM_ALERT_WINDOW',
  'service com.google.android.datatransport.runtime.backends.TransportBackendDiscovery',
  'service com.google.android.datatransport.runtime.scheduling.jobscheduling.JobInfoSchedulerService',
  'receiver com.google.android.datatransport.runtime.scheduling.jobscheduling.AlarmManagerSchedulerBroadcastReceiver',
 ]);
 const config=JSON.parse(readFileSync(join(mobile,'app.json'),'utf8')) as {expo:{plugins:unknown[]}};
 expect(config.expo.plugins).toContain('./plugins/with-release-permissions.cjs');
});

const sources=readdirSync(join(root,standIns),{recursive:true,encoding:'utf8'}).filter(name=>name.endsWith('.java')).map(name=>standIns+'/'+name).sort();

test('git keeps every source of the face landmarks module, including Java packages named android',()=>{
 // The app ignores its generated android/ and ios/ projects, and that pattern once hid the stand-ins
 // from git, so a clean checkout failed to build a release.
 const tracked=[...sources,faceModule+'/src/main/assets/face_landmarker.task',faceModule+'/src/main/java/cc/evuo/granea/face/FaceMesh.kt'];
 expect(sources.length).toBe(8);
 for(const file of tracked)expect(file+' '+spawnSync('git',['check-ignore','--quiet','--no-index',file],{cwd:root}).status).toBe(file+' 1');
});

test('the face landmarks module leaves the MediaPipe metrics uploaders out of the app',()=>{
 const gradle=readFileSync(join(root,faceModule,'build.gradle'),'utf8');
 const dependencies=[...gradle.matchAll(/implementation\s*\(?\s*'([^']+)'\)?\s*(\{[^}]*\})?/g)];
 // Pinned on purpose. Before changing the version, build a release, run
 // scripts/release/check-android-artifact.ts on it, and run `pnpm run test:release-face`.
 expect(dependencies.map(match=>match[1])).toEqual(['com.google.mediapipe:tasks-vision:1.5.0']);
 for(const [,name,block] of dependencies)expect(name+' '+(block??'')).toContain("exclude group: 'com.google.android.datatransport'");
 // The stand-ins must stay inert: no endpoint, nothing that stores an event or reaches the network.
 for(const file of sources)expect(readFileSync(join(root,file),'utf8')).not.toMatch(/https?:|java\.(net|io)|HttpURLConnection|SQLite|SharedPreferences/);
 const rules=readFileSync(join(root,faceModule,'proguard-rules.pro'),'utf8');
 expect(rules).toContain('-keep class com.google.mediapipe.framework.** { *; }');
 expect(rules).toContain('-keep class com.google.common.flogger.** { *; }');
 expect(rules).toContain('-keep class androidx.work.impl.WorkDatabase_Impl { public <init>(); }');
 // Hiding other missing-class warnings would let a new reference to an uploader through the release build.
 expect(rules.match(/^-dontwarn .*$/gm)).toEqual([
  '-dontwarn com.google.mediapipe.proto.CalculatorProfileProto$CalculatorProfile',
  '-dontwarn com.google.mediapipe.proto.GraphTemplateProto$CalculatorGraphTemplate',
 ]);
});

/** A minimal dex file that defines the given classes and also holds the given unrelated strings. */
function dex(classes:string[],strings:string[]=[]){
 const all=[...classes,...strings];
 const encoded=all.map(text=>new TextEncoder().encode(text));
 const stringIds=0x70,typeIds=stringIds+all.length*4,classDefs=typeIds+classes.length*4,data=classDefs+classes.length*32;
 const bytes=new Uint8Array(data+encoded.reduce((size,text)=>size+text.length+2,0));
 const view=new DataView(bytes.buffer);
 bytes.set(new TextEncoder().encode('dex\n035\0'));
 view.setUint32(0x38,all.length,true);view.setUint32(0x3c,stringIds,true);
 view.setUint32(0x40,classes.length,true);view.setUint32(0x44,typeIds,true);
 view.setUint32(0x60,classes.length,true);view.setUint32(0x64,classDefs,true);
 let offset=data;
 encoded.forEach((text,index)=>{
  view.setUint32(stringIds+index*4,offset,true);
  bytes[offset]=text.length;bytes.set(text,offset+1);
  offset+=text.length+2;
 });
 classes.forEach((_,index)=>{view.setUint32(typeIds+index*4,index,true);view.setUint32(classDefs+index*32,index,true);});
 return bytes;
}

const face='Lcom/google/mediapipe/framework/Graph;';
const stand='Lcom/google/android/datatransport/runtime/TransportRuntime;';
const files=['lib/arm64-v8a/libmediapipe_tasks_jni.so','lib/arm64-v8a/libLiteRt.so','assets/face_landmarker.task'];
const bytes=(...texts:string[])=>new TextEncoder().encode(texts.join('\0'));
const library=(...texts:string[])=>[{name:files[0]!,bytes:bytes('ELF',...texts)}];

test('the artifact check reads the classes a dex file defines, not the ones it mentions',()=>{
 expect(definedClasses(dex([face,stand],['Lcom/google/android/datatransport/cct/CctTransportBackend;']))).toEqual([face,stand]);
 expect(()=>definedClasses(new Uint8Array(200))).toThrow();
});

test('the artifact check accepts an update-enabled build with face detection',()=>{
 expect(artifactProblems({manifest:bytes('android.permission.INTERNET'),dex:[dex([face,stand])],files,libraries:library('mediapipe')})).toEqual([]);
});

test('the artifact check rejects diagnostics, an uploader, and a missing detector',()=>{
 const clean={manifest:bytes(),dex:[dex([face])],files,libraries:library()};
 const utf16=new Uint8Array(Buffer.from('android.permission.SYSTEM_ALERT_WINDOW','utf16le'));
 expect(artifactProblems({...clean,manifest:utf16})).toEqual(['The manifest contains android.permission.SYSTEM_ALERT_WINDOW.']);
 expect(artifactProblems({...clean,manifest:bytes('android.permission.SYSTEM_ALERT_WINDOW','com.google.android.datatransport.runtime.backends.TransportBackendDiscovery')}).length).toBe(2);
 const uploader='Lcom/google/android/datatransport/cct/internal/LogRequest;';
 expect(artifactProblems({...clean,dex:[dex([face]),dex([uploader])]})).toEqual(['The metrics uploader class '+uploader+' is in the app.']);
 // R8 can rename the uploader's classes, but not the endpoint it posts to.
 expect(artifactProblems({...clean,dex:[dex([face,'La/b;'],['hts/frbslgiggolai.o/0clgbthfra=snpoo'])]}).length).toBe(1);
 const clearcut=['https://play.googleapis.com/log','N29wireless_android_play_playlog24PortableClearcutUploaderE'];
 const isolated=bytes('android.permission.INTERNET','cc.evuo.granea.face.FaceScanService','isolatedProcess');
 expect(artifactProblems({...clean,manifest:isolated,libraries:library(...clearcut)})).toEqual([]);
 expect(artifactProblems({...clean,manifest:isolated,files:[...files,'lib/x86_64/libmediapipe_tasks_jni.so']})).toHaveLength(1);
 expect(artifactProblems({...clean,libraries:library(...clearcut)})).toHaveLength(2);
 expect(artifactProblems({...clean,libraries:[{name:'base/lib/arm64-v8a/libmediapipe_tasks_jni.so',bytes:bytes(...clearcut)}]})).toHaveLength(2);
 expect(artifactProblems({...clean,libraries:[{name:'lib/arm64-v8a/libLiteRt.so',bytes:bytes(...clearcut)}]}).length).toBe(2);
 expect(artifactProblems({...clean,libraries:[{name:'lib/arm64-v8a/libnot_mediapipe_tasks_jni.so',bytes:bytes(...clearcut)}]}).length).toBe(2);
 expect(artifactProblems({...clean,dex:[dex([face],['https://play.googleapis.com/log'])]}).length).toBe(1);
 for(const header of ['EAS-Client-ID','Expo-Fatal-Error','Expo-Recent-Failed-Update-IDs']){
  expect(artifactProblems({...clean,dex:[dex([face],[header])]})).toHaveLength(1);
 }
 expect(artifactProblems({...clean,dex:[dex(['La/b;'])],files:[]}).length).toBe(4);
});

test('only the isolated Android service constructs MediaPipe and reads the preview descriptor',()=>{
 const main=join(root,faceModule,'src/main');
 const manifest=readFileSync(join(main,'AndroidManifest.xml'),'utf8');
 const service=manifest.match(/<service\b[^>]*android:name="cc\.evuo\.granea\.face\.FaceScanService"[^>]*>/)?.[0];
 expect(service).toContain('android:isolatedProcess="true"');
 expect(service).toContain('android:exported="false"');
 const dir=join(main,'java/cc/evuo/granea/face');
 const read=(file:string)=>readFileSync(join(dir,file),'utf8');
 const detector=read('FaceMeshDetector.kt');
 expect(detector).toMatch(/check\(android\.os\.Process\.isIsolated\(\)\)[\s\S]*FaceLandmarker\.createFromOptions/);
 expect(read('FaceScanClient.kt')).toContain('ParcelFileDescriptor.MODE_READ_ONLY');
 expect(read('FaceScanService.kt')).toContain('FaceMeshDetector(applicationContext)');
 expect(read('GraneaFaceLandmarksModule.kt')).not.toContain('FaceMeshDetector');
 expect(readFileSync(join(main,'aidl/cc/evuo/granea/face/IFaceScan.aidl'),'utf8')).toContain('in ParcelFileDescriptor preview');
});
