import {afterEach,beforeEach,expect,jest,test} from 'bun:test';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createExportBuffer} from '../src/render/export-buffer';

beforeEach(()=>{jest.useFakeTimers();});
afterEach(()=>{jest.useRealTimers();});

test('caches are purged before a batch and once after its last photo, not in between',()=>{
 let purges=0;
 const buffer=createExportBuffer(()=>{purges++;},()=>{});
 const first=buffer.take(16);
 expect(purges).toBe(1);
 // Every effect stage of a photo takes the buffer again.
 expect(buffer.take(16)).toBe(first);
 buffer.release();
 jest.advanceTimersByTime(4000);
 expect(buffer.take(16)).toBe(first);
 jest.advanceTimersByTime(20000);
 expect(purges).toBe(1);
 buffer.release();
 buffer.release();
 jest.advanceTimersByTime(5000);
 expect(purges).toBe(2);
 expect(buffer.take(16)).not.toBe(first);
});

test('leaving the app frees memory at once, but never during an export',()=>{
 let purges=0;
 const buffer=createExportBuffer(()=>{purges++;},()=>{});
 buffer.drop();
 expect(purges).toBe(0);
 const pixels=buffer.take(16);
 buffer.drop();
 expect(purges).toBe(1);
 expect(buffer.take(16)).toBe(pixels);
 buffer.release();
 buffer.drop();
 expect(purges).toBe(2);
 jest.advanceTimersByTime(20000);
 expect(purges).toBe(2);
});

test('a buffer of another size is freed before the next one is created',()=>{
 let collected=0;
 const buffer=createExportBuffer(()=>{},()=>{collected++;});
 const whole=buffer.take(64);
 expect(buffer.take(64)).toBe(whole);
 expect(collected).toBe(0);
 expect(buffer.take(16).length).toBe(16);
 expect(collected).toBe(1);
 buffer.release();
 expect(buffer.take(64)).not.toBe(whole);
 expect(collected).toBe(2);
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

test('the installed Skia exposes the texture limit to JavaScript',()=>{
 for(const method of ['getGpuCacheLimit','setGpuCacheLimit']){
  expect(read('cpp/api/JsiSkSurfaceFactory.h')).toMatch(new RegExp(`installMethod\\(runtime, prototype, "${method}"`));
  expect(read('cpp/api/JsiSkSurfaceFactory.h')).toMatch(new RegExp(`getContext\\(\\)->${method}\\(`));
 }
});

// Lowering the limit deletes textures, which needs the context of this thread.
test.skipIf(!compiler)('the texture limit changes on the current context',()=>{
 const header=read('cpp/rnskia/RNSkPlatformContext.h');
 const methods=[/^  size_t getGpuCacheLimit\(\) \{[\s\S]*?^  \}/m,/^  void setGpuCacheLimit\(size_t bytes\) \{[\s\S]*?^  \}/m].map(method=>method.exec(header)?.[0]);
 if(methods.includes(undefined))throw new Error('RNSkPlatformContext.h no longer defines the texture limit');
 const dir=mkdtempSync(path.join(tmpdir(),'granea-skia-'));
 try{
  const source=path.join(dir,'limit.cpp'),binary=path.join(dir,'limit');
  writeFileSync(source,`
#include <cstddef>
struct GrDirectContext {
  bool current = false, valid = true;
  size_t limit = 256;
  size_t getResourceCacheLimit() const { return limit; }
  void setResourceCacheLimit(size_t bytes) { valid &= current; limit = bytes; }
};
struct Platform {
  GrDirectContext *context;
  GrDirectContext *getDirectContext() { return context; }
  void makeContextCurrent() { context->current = true; }
${methods.join('\n')}
};
int main() {
  Platform none{nullptr};
  none.setGpuCacheLimit(8);
  GrDirectContext context;
  Platform platform{&context};
  if (none.getGpuCacheLimit() != 0 || platform.getGpuCacheLimit() != 256) return 1;
  platform.setGpuCacheLimit(512);
  return context.valid && platform.getGpuCacheLimit() == 512 ? 0 : 2;
}
`);
  const build=Bun.spawnSync([compiler!,'-std=c++17',source,'-o',binary]);
  expect(build.stderr.toString()).toBe('');
  expect(Bun.spawnSync([binary]).exitCode).toBe(0);
 }finally{rmSync(dir,{recursive:true,force:true});}
},30000);

test('the installed Skia exposes the row encoder to JavaScript',()=>{
 expect(read('cpp/api/JsiSkImageFactory.h')).toMatch(/installMethod\(runtime, prototype, "MakeRowEncoder"/);
 for(const method of ['encodeRows','finish'])expect(read('cpp/api/JsiSkRowEncoder.h')).toMatch(new RegExp(`installHostMethod\\(runtime, prototype, "${method}"`));
});

// Compiles the row encoder of the installed Skia against an encoder that, like the real one, reads rows through its pixmap.
test.skipIf(!compiler)('rows given in parts reach the encoder in order, and wrong counts are refused',()=>{
 const encoder=/^class RowEncoder \{[\s\S]*?^\};/m.exec(read('cpp/api/JsiSkRowEncoder.h'))?.[0];
 if(!encoder)throw new Error('JsiSkRowEncoder.h no longer defines RowEncoder');
 const dir=mkdtempSync(path.join(tmpdir(),'granea-skia-'));
 try{
  const source=path.join(dir,'rows.cpp'),binary=path.join(dir,'rows');
  writeFileSync(source,`
#include <cstdint>
#include <memory>
#include <stdexcept>
#include <vector>
enum { kRGBA_8888_SkColorType, kPremul_SkAlphaType };
struct SkImageInfo {
  int w, h;
  static SkImageInfo Make(int w, int h, int, int) { return {w, h}; }
  int height() const { return h; }
  size_t minRowBytes() const { return w * 4; }
};
struct SkPixmap {
  uintptr_t base = 0; size_t rowBytes = 0; int h = 0;
  void reset(const SkImageInfo &info, const void *at, size_t bytes) { base = (uintptr_t)at; rowBytes = bytes; h = info.h; }
};
struct SkDynamicMemoryWStream { std::vector<uint8_t> bytes; };
struct SkEncoder {
  SkDynamicMemoryWStream *out; const SkPixmap &src; int row = 0;
  bool encodeRows(int count) {
    for (; count-- && row < src.h; row++) {
      auto at = (const uint8_t *)(src.base + row * src.rowBytes);
      out->bytes.insert(out->bytes.end(), at, at + src.rowBytes);
    }
    return true;
  }
};
template <int kind> struct Codec {
  struct Options { int fQuality = 0; };
  static std::unique_ptr<SkEncoder> Make(SkDynamicMemoryWStream *out, const SkPixmap &src, Options) {
    return std::unique_ptr<SkEncoder>(new SkEncoder{out, src});
  }
};
using SkPngEncoder = Codec<0>;
using SkJpegEncoder = Codec<1>;
${encoder}
template <typename F> bool refused(F work) { try { work(); return false; } catch (const std::runtime_error &) { return true; } }
int main() {
  const int width = 3, height = 7;
  std::vector<uint8_t> photo;
  for (int i = 0; i < width * height * 4; i++) photo.push_back(i);
  RowEncoder rows(width, height, false, 90);
  // The same strip is filled again and again, as the export does.
  std::vector<uint8_t> strip(width * 4 * 3);
  int next = 0;
  for (int count : {3, 3, 1}) {
    std::copy_n(photo.begin() + next * width * 4, count * width * 4, strip.begin());
    if (!refused([&] { rows.finish(); })) return 1;
    rows.encode(strip.data(), strip.size(), count);
    next += count;
  }
  if (!refused([&] { rows.encode(strip.data(), strip.size(), 1); })) return 2;
  if (rows.finish().bytes != photo) return 3;
  RowEncoder other(width, height, true, 90);
  if (!refused([&] { other.encode(strip.data(), strip.size(), 0); })) return 4;
  if (!refused([&] { other.encode(strip.data(), strip.size(), 4); })) return 5;
  return 0;
}
`);
  const build=Bun.spawnSync([compiler!,'-std=c++17','-include','algorithm',source,'-o',binary]);
  expect(build.stderr.toString()).toBe('');
  expect(Bun.spawnSync([binary]).exitCode).toBe(0);
 }finally{rmSync(dir,{recursive:true,force:true});}
},30000);
