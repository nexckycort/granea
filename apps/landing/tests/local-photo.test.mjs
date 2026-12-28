import {expect,test} from 'bun:test';
import {runInNewContext} from 'node:vm';

test('a previous local photo cannot overwrite the latest result or leak its URL',async()=>{
 const elements=new Map(),images=[],released=[];
 const element=()=>({
  style:{setProperty(){}},getContext:()=>null,toDataURL:()=>'',append(){},setAttribute(){},
 });
 const document={
  createElement:element,querySelectorAll:()=>[],
  querySelector(selector){
   if(!elements.has(selector))elements.set(selector,element());
   return elements.get(selector);
  },
 };
 const code=await Bun.file(new URL('../src/landing.ts',import.meta.url)).text();
 runInNewContext(new Bun.Transpiler({loader:'ts'}).transformSync(code.replace('export {}','')),{
  document,ResizeObserver:class{observe(){}},Image:class{constructor(){images.push(this);}},
  URL:{createObjectURL:file=>file,revokeObjectURL:url=>released.push(url)},
 });
 const input=elements.get('#file'),message=elements.get('#msg');
 const choose=url=>{input.files=[url];input.onchange();return images.at(-1);};
 const first=choose('blob:a'),second=choose('blob:b'),latest=choose('blob:c');
 latest.onload();
 expect(message.textContent).toContain('Vista previa local');
 first.onload();
 second.onerror();
 expect(message.textContent).toContain('Vista previa local');
 expect(released.sort((a,b)=>a.localeCompare(b))).toEqual(['blob:a','blob:b','blob:c']);
 choose('blob:d').onerror();
 expect(message.textContent).toContain('No se pudo abrir');
 expect(released.at(-1)).toBe('blob:d');
});
