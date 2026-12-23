// Checks that opening Granea deletes day-old leftovers of the system pickers and keeps recent ones.
// Needs an emulator that allows `adb root`, with Granea installed and opened once. ANDROID_SERIAL selects it.
import {execFileSync} from 'node:child_process';
import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';

const appId=process.env.GRANEA_PACKAGE??'cc.evuo.granea',data='/data/data/'+appId;
const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',timeout:30000});
const shell=command=>adb('shell',command);
adb('root');
adb('wait-for-device');
assert.match(shell('id'),/uid=0/,'This device does not allow adb root');
const owner=shell(`stat -c %U ${data}`).trim();
const photos=()=>shell(`ls ${data}/files/granea-photos`);
const before=photos();
shell(`am force-stop ${appId}`);
const stale=['ImagePicker/e2e-old.jpg','DocumentPicker/e2e-old.dng','granea-e2e-old.jpg'],recent='ImagePicker/e2e-recent.jpg';
for(const name of [...stale,recent])shell(`cd ${data}/cache && mkdir -p ImagePicker DocumentPicker && echo x > ${name} && chown ${owner}:${owner} ImagePicker DocumentPicker ${name}`);
for(const name of stale)shell(`touch -d '2020-01-01 00:00:00' ${data}/cache/${name}`);
shell(`restorecon -R ${data}/cache`);
shell(`monkey -p ${appId} -c android.intent.category.LAUNCHER 1`);
const left=()=>shell(`cd ${data}/cache && ls ImagePicker DocumentPicker . | grep e2e- || true`).trim().split('\n').sort().join();
for(const end=Date.now()+20000;left()!=='e2e-recent.jpg'&&Date.now()<end;)await wait(500);
assert.equal(left(),'e2e-recent.jpg');
assert.equal(photos(),before,'The library keeps every file');
shell(`rm ${data}/cache/${recent}`);
console.log('ok');
