// Checks that opening Granea without changing anything leaves the library file alone and copies it over its backup.
// Needs an emulator that allows `adb root`, with Granea installed, opened once and left open for ten seconds so
// thumbnails and dates are complete. ANDROID_SERIAL selects it.
import {execFileSync} from 'node:child_process';
import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';

const appId=process.env.GRANEA_PACKAGE??'cc.evuo.granea',folder='/data/data/'+appId+'/files/granea-library';
const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',timeout:30000});
const shell=command=>adb('shell',command).trim();
adb('root');
adb('wait-for-device');
assert.match(shell('id'),/uid=0/,'This device does not allow adb root');
shell(`am force-stop ${appId}`);
// A new file is moved over the old one on every save, so the inode tells whether there was one.
const main=()=>shell(`stat -c '%i %Y' ${folder}/library.json`),sum=name=>shell(`md5sum < ${folder}/${name}.json`);
const before=main();
shell(`touch -d '2020-01-01 00:00:00' ${folder}/backup.json`);
const copied=()=>shell(`stat -c %Y ${folder}/backup.json`)!=='1577836800';
shell(`monkey -p ${appId} -c android.intent.category.LAUNCHER 1`);
for(const end=Date.now()+20000;!copied()&&Date.now()<end;)await wait(500);
assert.ok(copied(),'The backup is copied again');
await wait(3000);
shell('input keyevent KEYCODE_HOME');
await wait(1000);
assert.equal(main(),before,'The library is not written');
assert.equal(sum('backup'),sum('library'));
console.log('ok');
