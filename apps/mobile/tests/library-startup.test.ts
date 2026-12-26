import {expect,test} from 'bun:test';
import {existsSync,readFileSync} from 'node:fs';
import {dirname,join,relative} from 'node:path';

const scanner=new Bun.Transpiler({loader:'tsx'});
const source=join(import.meta.dir,'..','src');
const deferred=['camera/camera-screen.tsx','memories/memories.tsx','presets/recipe-library.tsx','collage/templates-screen.tsx'];
const resolve=(base:string)=>['.tsx','.ts','/index.tsx','/index.ts'].map(end=>base+end).find(existsSync);

// Follows only static imports of values, the ones evaluated as soon as the importing module is.
function loadedWith(entry:string){
 const seen=new Set<string>();
 const visit=(file:string)=>{
  if(seen.has(file))return;
  seen.add(file);
  for(const {path:name,kind} of scanner.scanImports(readFileSync(file,'utf8'))){
   if(kind==='dynamic-import'||!name.startsWith('.'))continue;
   const next=resolve(join(dirname(file),name));
   if(next)visit(next);
  }
 };
 visit(join(source,entry));
 return new Set([...seen].map(file=>relative(source,file)));
}

test('opening the library does not load the camera, collages, memories or presets',()=>{
 for(const entry of ['app/_layout.tsx','app/index.tsx','app/camera.tsx','app/collage.tsx','app/layout-grid.tsx']){
  const loaded=loadedWith(entry);
  expect(deferred.filter(file=>loaded.has(file))).toEqual([]);
 }
});

test('the library still reaches each deferred tab through a dynamic import',()=>{
 const screen=readFileSync(join(source,'library/library-screen.tsx'),'utf8');
 const dynamic=scanner.scanImports(screen).filter(item=>item.kind==='dynamic-import').map(item=>item.path.slice(3)+'.tsx');
 expect(dynamic.toSorted()).toEqual(deferred.toSorted());
 for(const file of deferred)expect(existsSync(join(source,file))).toBe(true);
});
