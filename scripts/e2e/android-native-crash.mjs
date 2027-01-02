// Checks that a native crash is saved when Granea dies and collected the next time it opens.
// Needs an emulator that allows `adb root`. With a Nexo development key in the build, the crash also reaches
// that environment, tagged `mechanism: native`. ANDROID_SERIAL selects the emulator.
import {execFileSync} from 'node:child_process';
import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';

const appId=process.env.GRANEA_PACKAGE??'cc.evuo.granea',file=`/data/data/${appId}/no_backup/nexo-native-crash.txt`;
const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',timeout:30000});
const shell=command=>adb('shell',command);
adb('root');
adb('wait-for-device');
assert.match(shell('id'),/uid=0/,'This device does not allow adb root');
const pid=()=>shell(`pidof ${appId} || true`).trim();
const saved=()=>shell(`cat ${file} 2>/dev/null || true`).trim();
const until=async(check,message)=>{
 for(const end=Date.now()+30000;!check();){assert.ok(Date.now()<end,message);await wait(500);}
};
const open=async()=>{
 shell(`monkey -p ${appId} -c android.intent.category.LAUNCHER 1`);
 await until(pid,'Granea did not open');
 // Long enough for JavaScript to start and collect the crash.
 await wait(8000);
};
shell(`am force-stop ${appId}`);
await open();
assert.equal(saved(),'','An earlier crash was not collected');
const first=pid();
shell(`kill -SEGV ${first}`);
await until(()=>pid()!==first&&saved(),'The crash was not saved');
const [type,,build]=saved().split('\n');
assert.equal(type.trim(),'SIGSEGV');
console.log('Saved SIGSEGV from '+build.trim());
await open();
await until(()=>!saved(),'The crash was not collected');
assert.ok(pid(),'Granea stays open');
console.log('ok');
