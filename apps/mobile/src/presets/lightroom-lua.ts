import {InvalidPresetError} from './lightroom-xml';

export type LuaValue=string|number|boolean|LuaTable;
export type LuaTable={entries:[string|number,LuaValue][]};

const depthLimit=32;
const nodeLimit=200000;
const fail=():never=>{throw new InvalidPresetError();};

/** Reads the Lua table literal of an .lrtemplate file without evaluating any code. */
export function readLua(source:string):LuaValue{
 let index=0,nodes=0;
 function longBracket(){
  const open=/^\[(=*)\[/.exec(source.slice(index,index+64));
  if(!open)return undefined;
  const close=']'+open[1]+']';
  const end=source.indexOf(close,index+open[0].length);
  if(end<0)fail();
  const text=source.slice(index+open[0].length,end);
  index=end+close.length;
  return text.replace(/^\r?\n/,'');
 }
 function space(){
  for(;;){
   if(/\s/.test(source[index]??''))index++;
   else if(source.startsWith('--',index)){
    index+=2;
    if(longBracket()===undefined){const end=source.indexOf('\n',index);index=end<0?source.length:end+1;}
   }else return;
  }
 }
 function string(){
  const quote=source[index++];
  let text='';
  while(index<source.length&&source[index]!==quote){
   const char=source[index++];
   if(char!=='\\'){text+=char;continue;}
   const digits=/^\d{1,3}/.exec(source.slice(index,index+3));
   if(digits){
    // Lua writes non-ASCII text as decimal byte escapes, which are UTF-8 sequences.
    const bytes=[Number(digits[0])];
    index+=digits[0].length;
    for(let next=/^\\(\d{1,3})/.exec(source.slice(index,index+4));next;next=/^\\(\d{1,3})/.exec(source.slice(index,index+4))){
     bytes.push(Number(next[1]));index+=next[0].length;
    }
    text+=decodeUtf8(bytes);
    continue;
   }
   const next=source[index++];
   text+=next==='n'?'\n':next==='t'?'\t':next==='r'?'\r':next;
  }
  if(source[index++]!==quote)fail();
  return text;
 }
 function value(depth:number):LuaValue{
  if(++nodes>nodeLimit||depth>depthLimit)fail();
  space();
  const char=source[index];
  if(char==='"'||char==="'")return string();
  if(char==='['){const text=longBracket();if(text!==undefined)return text;}
  if(char==='{')return table(depth);
  const number=/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(source.slice(index,index+40));
  if(number){index+=number[0].length;return Number(number[0]);}
  const word=/^[A-Za-z_]\w*/.exec(source.slice(index,index+64));
  if(!word)return fail();
  index+=word[0].length;
  if(word[0]==='true')return true;
  if(word[0]==='false')return false;
  if(word[0]==='nil')return '';
  space();
  // Lightroom wraps localized strings as ZSTR "$$$/key=Text".
  if(source[index]==='"'||source[index]==="'")return string().replace(/^\$\$\$\/[^=]*=/,'');
  return fail();
 }
 function table(depth:number):LuaTable{
  index++;
  const entries:LuaTable['entries']=[];
  let position=1;
  for(;;){
   space();
   if(source[index]==='}'){index++;return {entries};}
   let key:string|number|undefined;
   if(source[index]==='['&&!/^\[=*\[/.test(source.slice(index,index+64))){
    index++;
    const raw=value(depth+1);
    space();
    if(source[index++]!==']'||typeof raw==='object')fail();
    key=typeof raw==='number'?raw:String(raw as string|boolean);
    space();
    if(source[index++]!=='=')fail();
   }else{
    const word=/^([A-Za-z_]\w*)\s*=(?!=)/.exec(source.slice(index,index+200));
    if(word){key=word[1];index+=word[0].length;}
   }
   entries.push([key??position++,value(depth+1)]);
   space();
   if(source[index]===','||source[index]===';')index++;
   else if(source[index]!=='}')fail();
  }
 }
 space();
 const assignment=/^[A-Za-z_]\w*\s*=/.exec(source.slice(index,index+64));
 if(assignment)index+=assignment[0].length;
 else if(source.startsWith('return',index))index+=6;
 return value(0);
}

export function decodeUtf8(bytes:ArrayLike<number>){
 let text='';
 for(let index=0;index<bytes.length;){
  const byte=bytes[index++];
  const extra=byte>=0xf0?3:byte>=0xe0?2:byte>=0xc0?1:0;
  let code=extra?byte&(0x3f>>extra):byte;
  for(let count=0;count<extra;count++)code=(code<<6)|(bytes[index++]&0x3f);
  text+=code<=0x10ffff?String.fromCodePoint(code):'\uFFFD';
 }
 return text;
}

export const field=(table:LuaValue|undefined,key:string)=>typeof table==='object'?table.entries.find(([name])=>name===key)?.[1]:undefined;

export function luaEntries(table:LuaTable):[string,Exclude<LuaValue,LuaTable>][]{
 return table.entries.flatMap(([key,value])=>typeof value==='object'?luaEntries(value):[[String(key),value]]);
}
