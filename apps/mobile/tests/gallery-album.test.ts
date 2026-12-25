import {expect,test} from 'bun:test';
import {readdirSync,readFileSync} from 'node:fs';

test('the Granea album follows its permission and never loses or repeats a photo',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/gallery-album-integration.mjs']);
 expect(result.exitCode,result.stderr.toString()).toBe(0);
});

test('every save goes through the helper that knows the album',()=>{
 const src=import.meta.dir+'/../src/';
 const users=readdirSync(src,{recursive:true,encoding:'utf8'}).filter(name=>/\.tsx?$/.test(name)&&readFileSync(src+name,'utf8').includes("'expo-media-library'"));
 expect(users.sort()).toEqual(['lib/gallery.ts','lib/permissions.ts']);
});

test('the album does not bring back the Android permissions to read photos',()=>{
 const {expo}=JSON.parse(readFileSync(import.meta.dir+'/../app.json','utf8')) as {expo:{android:{blockedPermissions:string[]}}};
 for(const name of ['READ_EXTERNAL_STORAGE','READ_MEDIA_IMAGES','READ_MEDIA_VIDEO','READ_MEDIA_VISUAL_USER_SELECTED'])expect(expo.android.blockedPermissions).toContain('android.permission.'+name);
});
