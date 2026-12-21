import {expect,test} from 'bun:test';
import {chmodSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

const root=join(import.meta.dir,'../..');
const mobile=join(root,'apps/mobile');
test('both native downloaders omit installation identifiers and error reports',()=>{
 const config=JSON.parse(readFileSync(join(mobile,'app.json'),'utf8')).expo;
 expect(config.updates.url).toBe('https://u.expo.dev/'+config.extra.eas.projectId);
 expect(config.runtimeVersion.policy).toBe('fingerprint');
 expect(config.updates.fallbackToCacheTimeout).toBe(0);
 expect(JSON.parse(readFileSync(join(mobile,'eas.json'),'utf8')).build.production.channel).toBe('production');
 for(const file of ['android/src/main/java/expo/modules/updates/loader/FileDownloader.kt','ios/EXUpdates/AppLoader/FileDownloader.swift']){
  const source=readFileSync(join(mobile,'node_modules/expo-updates',file),'utf8');
  expect(source).toContain('Expo-Runtime-Version');
  expect(source).not.toMatch(/EAS-Client-ID|Expo-Fatal-Error|Expo-Recent-Failed-Update-IDs/i);
 }
});

test('only ship OTA when every selected platform has a matching store delivery',()=>{
 const cwd=mkdtempSync(join(tmpdir(),'granea-ota-'));
 try{
  const hash='b'.repeat(40);
  const run=(cmd:string,args:string[],env={})=>spawnSync(cmd,args,{cwd,encoding:'utf8',env:{...process.env,...env}});
  const git=(...args:string[])=>expect(run('git',args).status).toBe(0);
  git('init','-q');
  git('-c','user.name=Test','-c','user.email=test@example.org','commit','-qm','fixture','--allow-empty');
  const eas=join(cwd,'eas');
  writeFileSync(eas,`#!/bin/sh
echo "production environment"
echo '{"hash":"${hash}","sources":[{"id":"expoConfig"},{"id":"updateClientPatch"},{"reasons":["expoAutolinkingAndroid","expoAutolinkingIos"]}]}'
`);
  chmodSync(eas,0o755);
  const decide=(mode='auto',platform='all')=>{
   const output=join(cwd,'out');
   writeFileSync(output,'');
   const result=run('bash',[join(root,'scripts/release/ota-plan.sh')],{
    PATH:cwd+':'+process.env.PATH,MODE:mode,PLATFORM:platform,RUNNER_TEMP:cwd,GITHUB_OUTPUT:output,GITHUB_STEP_SUMMARY:join(cwd,'summary'),
   });
   return result.status===0?readFileSync(output,'utf8').trim().split('\n').pop():'blocked';
  };
  expect(decide()).toBe('decision=build');
  git('tag','mobile-android-build/'+hash);
  expect(decide()).toBe('decision=build');
  expect(decide('update')).toBe('blocked');
  expect(decide('auto','android')).toBe('decision=update');
  git('tag','mobile-ios-build/'+hash);
  expect(decide()).toBe('decision=update');
  expect(decide('build')).toBe('decision=build');
  writeFileSync(eas,'#!/bin/sh\necho \'{"hash":"'+hash+'","sources":[]}\'\n');
  expect(decide()).toBe('blocked');
 }finally{rmSync(cwd,{recursive:true,force:true});}
});

test('the editor and local native modules have no direct network clients',()=>{
 const result=spawnSync('git',['grep','-nE','(fetch|XMLHttpRequest|WebSocket|EventSource|downloadFileAsync)[[:space:]]*\\(|URLSession|HttpURLConnection|OkHttpClient','--','apps/mobile/App.tsx','apps/mobile/src','apps/mobile/modules'],{cwd:root,encoding:'utf8'});
 expect(result.stdout).toBe('');
 expect(result.status).toBe(1);
});
