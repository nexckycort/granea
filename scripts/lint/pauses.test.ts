// On Android `setTimeout(resolve,0)` waits for the next frame. A long calculation that pauses with it can
// spend more time waiting than working, so pauses go through src/lib/pause.ts.
import {expect,test} from 'bun:test';
import {Glob} from 'bun';
import {join,resolve} from 'node:path';

const source=resolve(import.meta.dir,'../../apps/mobile/src');
/** Files that wait for a frame, or stop in the background, on purpose. */
const allowed=['lib/pause.ts','render/engine.tsx','render/tiles.ts','retouch/use-retouch.ts'];
/** A timer without delay, or with a delay of zero, that settles a promise. */
const timer=/new Promise[^;]*?setTimeout\(\s*(?:\w+|\(\)\s*=>\s*\{?\s*\w+\(\);?\s*\}?)\s*(?:,\s*0\s*)?\)/;

test('the check tells a pause made with a timer from other waits',()=>{
 for(const line of [
  'const pause=()=>new Promise<void>(resolve=>setTimeout(resolve,0));',
  'await new Promise<void>(resolve=>{setTimeout(resolve,0);});',
  'await new Promise<void>(done => { setTimeout(() => { done(); }, 0); });',
  'await new Promise(resolve=>setTimeout(resolve));',
 ])expect(line).toMatch(timer);
 for(const line of ['await new Promise(resolve=>setTimeout(resolve,60));','const id=setTimeout(close,0);'])expect(line).not.toMatch(timer);
});

test('long calculations pause through lib/pause.ts',async()=>{
 const found:string[]=[];
 for await(const path of new Glob('**/*.{ts,tsx}').scan(source))if(timer.test(await Bun.file(join(source,path)).text()))found.push(path);
 expect(found.sort()).toEqual(allowed);
});
