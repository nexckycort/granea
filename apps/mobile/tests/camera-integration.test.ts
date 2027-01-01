import {test} from 'bun:test';

// Each harness mocks different native modules and needs its own module registry.
function integration(name:string,...args:string[]){
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/'+name+'-integration.mjs',...args]);
 if(result.exitCode!==0)throw new Error(result.stderr.toString());
}

test('camera effect strip selects, cancels, resets and applies each effect independently of film tones',()=>integration('finder-menu'));
test('camera only forwards user controls to a started foreground session',()=>integration('camera'),30_000);
test('holding the viewfinder changes the format without disturbing focus and zoom',()=>integration('viewfinder-touch'),30_000);
test('camera settings toggle the horizon and forward only shared gravity readings',()=>integration('level'));
test('captures reach the right roll without leaving the viewfinder, and pairs and instant film open on their own',()=>integration('capture'));
test('photos develop in order in the background, and survive closing the app at any step',()=>integration('develop'));
test('imports, captures, copies and older photos get their real capture date',()=>integration('capture-date'));
test('a year in review saves every page once and cleans up when it stops',()=>integration('year-save'),60_000);
test('the camera permission step explains why and never tells people to allow it',()=>integration('camera-permission'));
test('the front camera preview is upright on iOS and Android',()=>{integration('frame-orientation','ios');integration('frame-orientation','android');});
test('Skia preview releases replaced images in the UI runtime',()=>integration('texture'));
test('capture viewer upgrades only the selected page and discards stale previews',()=>integration('capture-preview'));
