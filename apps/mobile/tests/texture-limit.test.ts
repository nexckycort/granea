import {expect,test} from 'bun:test';
import {createTextureLimit} from '../src/render/texture-limit';

const MiB=2**20,usual=256*MiB;
const photo=(width:number,height:number)=>({width:()=>width,height:()=>height});
function cache(limit=usual){
 const calls:number[]=[];
 return {calls,getGpuCacheLimit:()=>limit,setGpuCacheLimit(bytes:number){limit=bytes;calls.push(bytes);}};
}

test('photos that already fit leave the limit alone',()=>{
 const skia=cache(),textures=createTextureLimit(skia);
 for(const [width,height] of [[4000,3000],[8000,6000],[8192,6144]] as const)textures.fit([photo(width,height)],width,height);
 textures.restore();
 expect(skia.calls).toEqual([]);
});

test('the limit covers what a stage reads, and little more',()=>{
 const skia=cache(),textures=createTextureLimit(skia),big=photo(12000,9000),bytes=12000*9000*4;
 const extra=()=>skia.getGpuCacheLimit()-bytes;
 textures.fit([big],9309,6981);
 expect(extra()).toBe(64*MiB);
 // Mipmaps add a third. A film border shrinks the photo further than the output.
 textures.fit([big],3840,2880);
 expect(extra()).toBe(bytes/3+64*MiB);
 textures.fit([big],9309,6981,.6);
 expect(extra()).toBe(bytes/3+64*MiB);
 textures.fit([big,big],9309,6981);
 expect(extra()).toBe(bytes+64*MiB);
});

test('a later stage that reads less lowers the limit, never below the usual one',()=>{
 const skia=cache(),textures=createTextureLimit(skia);
 textures.fit([photo(12000,9000)],9309,6981);
 textures.fit([photo(6000,4500)],6000,4500);
 expect(skia.getGpuCacheLimit()).toBe(usual);
 textures.restore();
 expect(skia.calls).toHaveLength(2);
});

test('without a GPU cache nothing changes',()=>{
 const skia=cache(0),textures=createTextureLimit(skia);
 textures.fit([photo(12000,9000)],9309,6981);
 textures.restore();
 expect(skia.calls).toEqual([]);
});
