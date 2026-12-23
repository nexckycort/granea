import {afterEach,beforeEach,expect,jest,test} from 'bun:test';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createExportBuffer} from '../src/render/export-buffer';

beforeEach(()=>{jest.useFakeTimers();});
afterEach(()=>{jest.useRealTimers();});

test('a batch keeps its caches and gives them back once after the last photo',()=>{
 let purges=0;
 const buffer=createExportBuffer(()=>{purges++;});
 const first=buffer.take(16);
 // Every effect stage of a photo takes the buffer again.
 expect(buffer.take(16)).toBe(first);
 buffer.release();
 jest.advanceTimersByTime(4000);
 expect(buffer.take(16)).toBe(first);
 jest.advanceTimersByTime(20000);
 expect(purges).toBe(0);
 buffer.release();
 buffer.release();
 jest.advanceTimersByTime(5000);
 expect(purges).toBe(1);
 expect(buffer.take(16)).not.toBe(first);
});

test('leaving the app frees memory at once, but never during an export',()=>{
 let purges=0;
 const buffer=createExportBuffer(()=>{purges++;});
 buffer.drop();
 const pixels=buffer.take(16);
 buffer.drop();
 expect(purges).toBe(0);
 expect(buffer.take(16)).toBe(pixels);
 buffer.release();
 buffer.drop();
 expect(purges).toBe(1);
 jest.advanceTimersByTime(20000);
 expect(purges).toBe(1);
});

const skia=path.dirname(require.resolve('@shopify/react-native-skia/package.json'));
const read=(file:string)=>readFileSync(path.join(skia,file),'utf8');
const compiler=Bun.which('c++')??Bun.which('clang++')??Bun.which('g++');

test('the installed Skia exposes the purge to JavaScript',()=>{
 expect(read('cpp/api/JsiSkSurfaceFactory.h')).toMatch(/installMethod\(runtime, prototype, "purgeCaches"/);
 expect(read('cpp/api/JsiSkSurfaceFactory.h')).toMatch(/void purgeCaches\(\) \{[\s\S]*?SkGraphics::PurgeResourceCache\(\);[\s\S]*?getContext\(\)->purgeGpuCache\(\);/);
 expect(read('android/cpp/rnskia-android/RNSkAndroidPlatformContext.h')).toMatch(/void makeContextCurrent\(\) override \{\s+OpenGLContext::getInstance\(\)\.makeCurrent\(\);/);
});

// Compiles the purge of the installed Skia against a cache that, like the real one, keeps what pending work uses.
test.skipIf(!compiler)('purging frees unused resources on the current context',()=>{
 const method=/^  void purgeGpuCache\(\) \{[\s\S]*?^  \}/m.exec(read('cpp/rnskia/RNSkPlatformContext.h'))?.[0];
 if(!method)throw new Error('RNSkPlatformContext.h no longer defines purgeGpuCache');
 const dir=mkdtempSync(path.join(tmpdir(),'granea-skia-'));
 try{
  const source=path.join(dir,'purge.cpp'),binary=path.join(dir,'purge');
  writeFileSync(source,`
enum class GrPurgeResourceOptions { kAllResources, kScratchResourcesOnly };
struct GrDirectContext {
  bool current = false, valid = true;
  int pending = 2, unlocked = 3, inUse = 1;
  void flushAndSubmit() { valid &= current; unlocked += pending; pending = 0; }
  void purgeUnlockedResources(GrPurgeResourceOptions options) {
    valid &= current && options == GrPurgeResourceOptions::kAllResources;
    unlocked = 0;
  }
};
struct Platform {
  GrDirectContext *context;
  GrDirectContext *getDirectContext() { return context; }
  void makeContextCurrent() { context->current = true; }
${method}
};
int main() {
  Platform{nullptr}.purgeGpuCache();
  GrDirectContext context;
  Platform{&context}.purgeGpuCache();
  return context.valid && !context.pending && !context.unlocked && context.inUse == 1 ? 0 : 1;
}
`);
  const build=Bun.spawnSync([compiler!,'-std=c++17',source,'-o',binary]);
  expect(build.stderr.toString()).toBe('');
  expect(Bun.spawnSync([binary]).exitCode).toBe(0);
 }finally{rmSync(dir,{recursive:true,force:true});}
},30000);
