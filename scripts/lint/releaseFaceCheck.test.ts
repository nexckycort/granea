import {expect,test} from 'bun:test';
import {existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {emulators,extra,faceCheckArgs,faceCheckResult,tag} from '../release/check-face-detection.ts';

const root=join(import.meta.dir,'../..');

test('the release face check passes only when landmarks come back',()=>{
 expect(faceCheckResult('--------- beginning of main\n')).toBeUndefined();
 expect(faceCheckResult('--------- beginning of main\n{"faces":1,"outlinePoints":36}\n')).toEqual({ok:true,faces:1});
 // What a release build without the Flogger keep rule logs.
 const broken=faceCheckResult('{"error":"java.lang.ExceptionInInitializerError"}\n');
 expect(broken).toEqual({ok:false,problem:'Face detection failed in the release build: java.lang.ExceptionInInitializerError'});
 expect(faceCheckResult('{"faces":0,"outlinePoints":0}')?.ok).toBe(false);
 expect(faceCheckResult('{"faces":1,"outlinePoints":0}')?.ok).toBe(false);
 expect(faceCheckResult('{"faces":1')?.ok).toBe(false);
});

test('the release face check never picks a phone',()=>{
 const devices='List of devices attached\n20c34ead\tdevice\nemulator-5556\tdevice\nemulator-5558\toffline\n\n';
 expect(emulators(devices)).toEqual(['emulator-5556']);
});

test('the app answers the release face check with the names the script waits for',()=>{
 const module=readFileSync(join(root,'apps/mobile/modules/granea-face-landmarks/android/src/main/java/cc/evuo/granea/face/GraneaFaceLandmarksModule.kt'),'utf8');
 expect(module).toContain(`CHECK_EXTRA = "${extra}"`);
 expect(module).toContain(`CHECK_TAG = "${tag}"`);
 // React Native turns `assets/portrait.jpg` into the drawable the module opens.
 expect(module).toContain('CHECK_PHOTO = "assets_portrait"');
 expect(existsSync(join(root,'apps/mobile/assets/portrait.jpg'))).toBe(true);
 // The check must stay inert: nothing from the intent but the flag, and no component of its own.
 expect(module.match(/\.intent\b/g)?.length).toBe(1);
 expect(readFileSync(join(root,'apps/mobile/modules/granea-face-landmarks/android/src/main/AndroidManifest.xml'),'utf8').trim()).toBe('<manifest />');
});

test('the release APK can be passed alone or on either side of the emulator selector',()=>{
 expect(faceCheckArgs(['app.apk'])).toEqual({apk:'app.apk',requested:undefined});
 const explicit={apk:'app.apk',requested:'emulator-5554'};
 expect(faceCheckArgs(['app.apk','--serial',explicit.requested])).toEqual(explicit);
 expect(faceCheckArgs(['--serial',explicit.requested,'app.apk'])).toEqual(explicit);
 expect(faceCheckArgs(['app.apk','--serial'])).toBeUndefined();
 expect(faceCheckArgs(['--serial',explicit.requested])).toBeUndefined();
});
