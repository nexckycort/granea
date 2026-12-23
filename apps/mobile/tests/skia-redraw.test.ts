import {expect,test} from 'bun:test';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';

const compiler=Bun.which('c++')??Bun.which('clang++')??Bun.which('g++');
const header=readFileSync(path.join(path.dirname(require.resolve('@shopify/react-native-skia/package.json')),'cpp/rnskia/RNSkView.h'),'utf8');

function method(name:string){
 const code=new RegExp(`^  void ${name}\\(\\) \\{[\\s\\S]*?^  \\}`,'m').exec(header)?.[0];
 if(!code)throw new Error(`RNSkView.h no longer defines ${name}`);
 return code;
}

// Compiles the redraw methods of the installed Skia. The renderer sets a newer
// picture while it draws, as the JS thread does during a drag or a resize.
test.skipIf(!compiler)('a picture set while Skia draws still reaches the screen',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'granea-skia-'));
 try{
  const source=path.join(dir,'redraw.cpp'),binary=path.join(dir,'redraw');
  writeFileSync(source,`
#include <atomic>
#include <functional>
#include <memory>
#include <queue>
std::queue<std::function<void()>> uiThread;
struct Context {
  void runOnMainThread(std::function<void()> task) { uiThread.push(std::move(task)); }
};
struct Renderer {
  int picture = 0, shown = 0;
  std::function<void()> whileDrawing;
  void renderImmediate(int) {
    int drawn = picture;
    if (auto callback = std::exchange(whileDrawing, nullptr)) callback();
    shown = drawn;
  }
};
struct RNSkView : std::enable_shared_from_this<RNSkView> {
  std::shared_ptr<Renderer> _renderer = std::make_shared<Renderer>();
  std::shared_ptr<Context> _platformContext = std::make_shared<Context>();
  std::shared_ptr<Context> getPlatformContext() { return _platformContext; }
  int _canvasProvider = 0;
  std::atomic<bool> _redrawRequested = {false};
${method('requestRedraw')}
${method('redraw')}
  void setPicture(int picture) { _renderer->picture = picture; requestRedraw(); }
};
bool showsLast(bool immediate) {
  auto view = std::make_shared<RNSkView>();
  view->_renderer->whileDrawing = [&] { view->setPicture(2); };
  if (immediate) { view->_renderer->picture = 1; view->redraw(); }
  else view->setPicture(1);
  while (!uiThread.empty()) { auto task = uiThread.front(); uiThread.pop(); task(); }
  return view->_renderer->shown == 2;
}
int main() { return (showsLast(false) ? 0 : 1) + (showsLast(true) ? 0 : 2); }
`);
  const build=Bun.spawnSync([compiler!,'-std=c++17','-include','utility',source,'-o',binary]);
  expect(build.stderr.toString()).toBe('');
  expect(Bun.spawnSync([binary]).exitCode).toBe(0);
 }finally{rmSync(dir,{recursive:true,force:true});}
},30000);
