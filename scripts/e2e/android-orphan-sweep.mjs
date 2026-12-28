// Checks that opening Granea deletes old photo files that no photo uses, in every subfolder, and keeps the rest.
// Needs an emulator that allows `adb root`, with Granea installed and opened once, no preserved library copies,
// and at least two photos such as the samples. ANDROID_SERIAL selects it.
import {execFileSync} from 'node:child_process';
import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';

const appId=process.env.GRANEA_PACKAGE??'cc.evuo.granea',data='/data/data/'+appId,folder=data+'/files/granea-photos';
const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',timeout:30000});
const shell=command=>adb('shell',command);
adb('root');
adb('wait-for-device');
assert.match(shell('id'),/uid=0/,'This device does not allow adb root');
const owner=shell(`stat -c %U ${data}`).trim();
const files=()=>shell(`cd ${folder} && find . -type f`).trim().split('\n').sort();
shell(`am force-stop ${appId}`);
const before=files(),library=shell(`cat ${data}/files/granea-library/library.json | md5sum`);
const old=['e2e-old.jpg','masks/e2e-old.png','e2e-sources/e2e-old.jpg'],recent='e2e-recent.jpg';
for(const name of [...old,recent])shell(`cd ${folder} && mkdir -p masks e2e-sources && echo x > ${name} && chown ${owner}:${owner} masks e2e-sources ${name}`);
for(const name of old)shell(`touch -d '2020-01-01 00:00:00' ${folder}/${name}`);
shell(`restorecon -R ${folder}`);
shell(`monkey -p ${appId} -c android.intent.category.LAUNCHER 1`);
const left=()=>files().filter(name=>name.includes('e2e-')).join();
for(const end=Date.now()+20000;left()!=='./'+recent&&Date.now()<end;)await wait(500);
assert.equal(left(),'./'+recent);
shell(`rm ${folder}/${recent} && rmdir ${folder}/e2e-sources`);
assert.deepEqual(files(),before,'The library keeps every file');
assert.equal(shell(`cat ${data}/files/granea-library/library.json | md5sum`),library,'The library does not change');
console.log('ok');
