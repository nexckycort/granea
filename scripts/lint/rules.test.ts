// Checks that the project lint rules reject the patterns they exist for and accept the intended
// alternatives. Fixtures are linted in a temporary copy of the repository layout because the rules
// are scoped by path.
import {expect,test} from 'bun:test';
import {spawnSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';

const root=resolve(import.meta.dir,'../..');
const oxlint=join(root,'node_modules/.bin/oxlint');

/** Returns the files that the given rule reports, with line numbers, as `path:line`. */
function lint(files:Record<string,string>,rule:string){
 const dir=mkdtempSync(join(tmpdir(),'granea-lint-'));
 try{
  // Import restrictions only inspect syntax. Avoid starting the TypeScript backend for these fixtures.
  const config=JSON.parse(readFileSync(join(root,'.oxlintrc.json'),'utf8'));
  if(rule==='no-restricted-imports')config.options.typeAware=false;
  writeFileSync(join(dir,'.oxlintrc.json'),JSON.stringify(config));
  // The type-aware backend is resolved from the linted project's node_modules.
  symlinkSync(join(root,'node_modules'),join(dir,'node_modules'));
  writeFileSync(join(dir,'tsconfig.json'),JSON.stringify({compilerOptions:{strict:true,target:'ES2022',lib:['ES2022'],module:'ESNext',moduleResolution:'Bundler',noEmit:true,skipLibCheck:true,types:[]},include:['**/*.ts','**/*.tsx']}));
  for(const [path,source] of Object.entries(files)){
   mkdirSync(dirname(join(dir,path)),{recursive:true});
   writeFileSync(join(dir,path),source);
  }
  const result=spawnSync(oxlint,['--quiet','-f','unix'],{cwd:dir,encoding:'utf8'});
  const output=result.stdout+result.stderr;
  if(output.includes('Failed to find'))throw new Error(output);
  return output.split('\n').filter(line=>line.includes(rule)).map(line=>line.split(':').slice(0,2).join(':'));
 }finally{rmSync(dir,{recursive:true,force:true});}
}

const storageImport="import AsyncStorage from '@react-native-async-storage/async-storage';\nexport const read=()=>AsyncStorage.getItem('k');\n";

test('views cannot read AsyncStorage directly, the storage boundary can',()=>{
 const output=lint({'apps/mobile/src/Screen.tsx':storageImport,'apps/mobile/src/library/storage.ts':storageImport},'no-restricted-imports');
 expect(output).toEqual(['apps/mobile/src/Screen.tsx:1']);
});

test('core modules cannot import React Native, views can',()=>{
 const platform="import {Image} from 'react-native';\nexport const image=Image;\n";
 const output=lint({'apps/mobile/src/editor/model.ts':platform,'apps/mobile/src/render/shader.ts':"import {Skia} from '@shopify/react-native-skia';\nexport const skia=Skia;\n",'apps/mobile/src/editor/editor.tsx':platform},'no-restricted-imports');
 expect(output.sort()).toEqual(['apps/mobile/src/editor/model.ts:1','apps/mobile/src/render/shader.ts:1']);
});

test('unawaited promises such as file copies are rejected',()=>{
 const output=lint({'apps/mobile/src/files.ts':`
declare const file:{copy(to:string):Promise<void>};
export async function bad(){file.copy('a');}
export async function good(){await file.copy('a');}
export function fire(){void file.copy('a');}
`},'no-floating-promises');
 expect(output).toEqual(['apps/mobile/src/files.ts:3']);
});

test('untyped JSON cannot flow into typed app state',()=>{
 const output=lint({'apps/mobile/src/parse.ts':`
type Library={photos:string[]};
export function bad(raw:string){const data:Library=JSON.parse(raw);return data;}
export function good(raw:string){const data:unknown=JSON.parse(raw);return data;}
`},'no-unsafe-assignment');
 expect(output).toEqual(['apps/mobile/src/parse.ts:3']);
});

test('fonts are imported one weight at a time',()=>{
 const output=lint({
  'apps/mobile/src/Bad.tsx':"import {Inter_400Regular} from '@expo-google-fonts/inter';\nexport const font=Inter_400Regular;\n",
  'apps/mobile/src/Good.tsx':"import {Inter_400Regular} from '@expo-google-fonts/inter/400Regular';\nexport const font=Inter_400Regular;\n",
 },'no-restricted-imports');
 expect(output).toEqual(['apps/mobile/src/Bad.tsx:1']);
});

test('bundled assets are opened through assetFile only',()=>{
 const asset="import {Asset} from 'expo-asset';\nexport const load=(module:number)=>Asset.fromModule(module);\n";
 const output=lint({'apps/mobile/src/Screen.tsx':asset,'apps/mobile/src/library/storage.ts':asset,'apps/mobile/src/lib/asset-file.ts':asset},'no-restricted-imports');
 expect(output.sort()).toEqual(['apps/mobile/src/Screen.tsx:1','apps/mobile/src/library/storage.ts:1']);
});

test('views use the shared touch feedback, the UI kit builds it',()=>{
 const raw="import {Pressable} from 'react-native';\nexport const button=Pressable;\n";
 const output=lint({
  'apps/mobile/src/Screen.tsx':raw,'apps/mobile/src/components/ui/press.tsx':raw,
  'apps/mobile/src/Good.tsx':"import {View} from 'react-native';\nexport const view=View;\n",
 },'no-restricted-imports');
 expect(output).toEqual(['apps/mobile/src/Screen.tsx:1']);
});

test('state transitions must handle every variant',()=>{
 const output=lint({'apps/mobile/src/state.ts':`type EventKind='start'|'cancel';
export function bad(event:EventKind){switch(event){case 'start':return true;}}
export function good(event:EventKind){switch(event){case 'start':return true;case 'cancel':return false;}}
`},'switch-exhaustiveness-check');
 expect(output).toEqual(['apps/mobile/src/state.ts:2']);
});
