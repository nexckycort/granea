export type XmlNode={name:string;attrs:Record<string,string>;children:XmlNode[];text:string;activeMask?:boolean};

export class InvalidPresetError extends Error{constructor(){super(invalidPreset);}}
export const invalidPreset='Este archivo no es un preset de Lightroom.';
const depthLimit=32;
const nodeLimit=20000;
/** Local adjustments can hold thousands of brush dabs; they are scanned for active values instead of being kept. */
export const maskKeys=/BasedCorrections$|^RetouchAreas$|^RetouchInfo$/;
const attribute=/([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

export const localName=(name:string)=>name.slice(name.indexOf(':')+1);
const fail=():never=>{throw new InvalidPresetError();};

export function isActiveLocal(key:string,value:string){
 if(!key.startsWith('Local'))return false;
 const number=Number(value.trim());
 return value.trim()!==''&&Number.isFinite(number)&&number!==0;
}

export function decodeEntities(text:string){
 return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(_,entity:string)=>{
  if(entity[0]==='#'){
   const code=entity[1]==='x'||entity[1]==='X'?parseInt(entity.slice(2),16):Number(entity.slice(1));
   return code>0&&code<=0x10ffff?String.fromCodePoint(code):'';
  }
  return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[entity.toLowerCase()]??'';
 });
}

function tagEnd(source:string,from:number){
 let quote='';
 for(let index=from;index<source.length;index++){
  const char=source[index];
  if(quote){if(char===quote)quote='';}
  else if(char==='"'||char==="'")quote=char;
  else if(char==='>')return index;
 }
 return fail();
}

function closing(source:string,marker:string,from:number){
 const end=source.indexOf(marker,from);
 return end<0?fail():end;
}

/** A linear XML reader for XMP packets. It rejects DTDs, so entity expansion cannot happen. */
export function parseXml(source:string):XmlNode{
 const root:XmlNode={name:'',attrs:{},children:[],text:''};
 const stack=[root];
 let count=0,index=0;
 let skipped=0,skipText='';
 while(index<source.length){
  const open=source.indexOf('<',index);
  const text=source.slice(index,open<0?source.length:open);
  if(text){if(skipped)skipText+=text;else stack[stack.length-1].text+=decodeEntities(text);}
  if(open<0)break;
  if(source.startsWith('<!--',open)){index=closing(source,'-->',open+4)+3;continue;}
  if(source.startsWith('<![CDATA[',open)){
   const end=closing(source,']]>',open+9);
   if(!skipped)stack[stack.length-1].text+=source.slice(open+9,end);
   index=end+3;continue;
  }
  if(source.startsWith('<?',open)){index=closing(source,'?>',open+2)+2;continue;}
  if(source.startsWith('<!',open))fail();
  const end=tagEnd(source,open+1);
  index=end+1;
  const body=source.slice(open+1,end).trim();
  const parent=stack[stack.length-1];
  if(body.startsWith('/')){
   const name=body.slice(1).trim();
   if(skipped>1){
    if(isActiveLocal(localName(name),skipText))parent.activeMask=true;
    skipped--;continue;
   }
   if(stack.length===1||parent.name!==name)fail();
   skipped=0;
   stack.pop();
   continue;
  }
  const selfClosing=body.endsWith('/');
  const content=selfClosing?body.slice(0,-1):body;
  const name=/^[^\s/>]+/.exec(content)?.[0]??fail();
  const attrs:Record<string,string>={};
  for(const item of content.slice(name.length).matchAll(attribute))attrs[item[1]]=decodeEntities(item[2]??item[3]??'');
  if(skipped){
   if(Object.entries(attrs).some(([key,value])=>isActiveLocal(localName(key),value)))parent.activeMask=true;
   skipText='';
   if(!selfClosing)skipped++;
   continue;
  }
  if(++count>nodeLimit||stack.length>depthLimit)fail();
  const node:XmlNode={name,attrs,children:[],text:''};
  parent.children.push(node);
  if(maskKeys.test(localName(name))){
   node.activeMask=Object.entries(attrs).some(([key,value])=>isActiveLocal(localName(key),value));
   if(!selfClosing){stack.push(node);skipped=1;skipText='';}
   continue;
  }
  if(!selfClosing)stack.push(node);
 }
 if(stack.length>1)fail();
 return root;
}

export function* walk(node:XmlNode):Generator<XmlNode>{
 yield node;
 for(const child of node.children)yield* walk(child);
}
