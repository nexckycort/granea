import {decodeUtf8,field,luaEntries,readLua} from './lightroom-lua';
import {invalidPreset,isActiveLocal,localName,maskKeys,parseXml,walk,type XmlNode} from './lightroom-xml';

export type LightroomValue=string|number|boolean|number[];
export type LightroomSettings={name?:string;group?:string;look?:string;values:Record<string,LightroomValue>;extras:('look'|'masks')[]};

/** Lightroom Mobile DNG packets carry brush strokes, so the limit is well above a plain preset. */
const sourceLimit=8*1024*1024;
const crsNamespace='http://ns.adobe.com/camera-raw-settings/1.0/';
const tooLarge='El archivo de preset es demasiado grande.';
/** Profiles that match Lightroom's default rendering of JPEG and HEIC photos. */
export const defaultProfiles=/^(|Default Color|Default Monochrome|Adobe Standard|Adobe Color|Adobe Monochrome|Embedded|Camera Standard|Camera Monochrome)$/;
export const monochromeProfile=/Monochrome/i;
const appliesLook=(name:string|undefined)=>name!==undefined&&!defaultProfiles.test(name.trim());

function scalar(raw:string):LightroomValue{
 const text=raw.trim();
 if(/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(text))return Number(text);
 if(text==='True'||text==='true')return true;
 if(text==='False'||text==='false')return false;
 return text;
}

function pairs(items:string[]){
 const values=items.flatMap(item=>item.split(',').map(Number));
 return values.length>0&&values.every(Number.isFinite)?values:undefined;
}

const items=(node:XmlNode)=>[...walk(node)].filter(child=>localName(child.name)==='li').map(child=>child.text.trim());

export function parseXmpPreset(source:string):LightroomSettings{
 if(source.length>sourceLimit)throw new Error(tooLarge);
 const nodes=[...walk(parseXml(source))];
 const prefixes=new Set(nodes.flatMap(node=>Object.entries(node.attrs).filter(([key,value])=>key.startsWith('xmlns:')&&value===crsNamespace).map(([key])=>key.slice(6))));
 if(!prefixes.size)throw new Error(invalidPreset);
 const isCrs=(name:string)=>prefixes.has(name.slice(0,name.indexOf(':')));
 const description=nodes.find(node=>localName(node.name)==='Description'&&(Object.keys(node.attrs).some(isCrs)||node.children.some(child=>isCrs(child.name))));
 if(!description)throw new Error(invalidPreset);
 const settings:LightroomSettings={values:{},extras:[]};
 const extras=new Set<'look'|'masks'>();
 for(const [key,value] of Object.entries(description.attrs))if(isCrs(key))settings.values[localName(key)]=scalar(value);
 for(const child of description.children){
  if(!isCrs(child.name))continue;
  const key=localName(child.name);
  if(key==='Look'){
   const look=[...walk(child)].find(node=>Object.keys(node.attrs).some(isCrs)||node.children.some(entry=>isCrs(entry.name)));
   const nameAttribute=Object.entries(look?.attrs??{}).find(([name])=>isCrs(name)&&localName(name)==='Name')?.[1];
   settings.look=(nameAttribute??look?.children.find(entry=>localName(entry.name)==='Name')?.text)?.trim();
   if(appliesLook(settings.look))extras.add('look');
   continue;
  }
  if(maskKeys.test(key)){
   if(child.activeMask)extras.add('masks');
   continue;
  }
  const list=items(child);
  const container=child.children[0]?localName(child.children[0].name):'';
  if(container==='Alt')settings.values[key]=list[0]??'';
  else if(container==='Seq'||container==='Bag'){
   const values=pairs(list);
   if(values)settings.values[key]=values;
  }else settings.values[key]=scalar(child.text);
 }
 if(typeof settings.values.Name==='string')settings.name=settings.values.Name;
 if(typeof settings.values.Group==='string')settings.group=settings.values.Group;
 if(typeof settings.values.LookTable==='string'||typeof settings.values.RGBTable==='string')extras.add('look');
 settings.extras=[...extras];
 return settings;
}

export function parseLrtemplate(source:string):LightroomSettings{
 if(source.length>sourceLimit)throw new Error(tooLarge);
 const root=readLua(source);
 const settings=field(field(root,'value'),'settings');
 if(typeof settings!=='object')throw new Error(invalidPreset);
 const result:LightroomSettings={values:{},extras:[]};
 const extras=new Set<'look'|'masks'>();
 for(const [key,value] of settings.entries){
  if(typeof key!=='string')continue;
  if(typeof value!=='object'){result.values[key]=value;continue;}
  if(maskKeys.test(key)){
   if(luaEntries(value).some(([name,entry])=>typeof entry!=='object'&&isActiveLocal(name,String(entry))))extras.add('masks');
   continue;
  }
  if(key==='Look'){
   const name=field(value,'Name');
   result.look=typeof name==='string'?name.trim():undefined;
   if(appliesLook(result.look))extras.add('look');
   continue;
  }
  const list=value.entries.map(([,entry])=>entry);
  if(list.length&&list.every(entry=>typeof entry==='number'))result.values[key]=list as number[];
 }
 const title=field(root,'title');
 if(typeof title==='string'&&title.trim())result.name=title;
 if(typeof result.values.LookTable==='string'||typeof result.values.RGBTable==='string')extras.add('look');
 result.extras=[...extras];
 return result;
}

/** Lightroom Mobile presets ship as DNG files that embed the settings as an XMP packet, sometimes after other packets. */
export function extractXmpPacket(bytes:Uint8Array){
 const closing='</x:xmpmeta>';
 for(let start=findBytes(bytes,'<x:xmpmeta',0);start>=0;start=findBytes(bytes,'<x:xmpmeta',start+1)){
  const end=findBytes(bytes,closing,start);
  if(end<0)return undefined;
  if(end+closing.length-start>sourceLimit)continue;
  const packet=bytes.subarray(start,end+closing.length);
  if(findBytes(packet,crsNamespace,0)>=0)return typeof TextDecoder==='undefined'?decodeUtf8(packet):new TextDecoder().decode(packet);
 }
 return undefined;
}

function findBytes(bytes:Uint8Array,text:string,from:number){
 const first=text.charCodeAt(0);
 for(let index=bytes.indexOf(first,from);index>=0&&index<=bytes.length-text.length;index=bytes.indexOf(first,index+1)){
  let match=true;
  for(let offset=1;offset<text.length&&match;offset++)match=bytes[index+offset]===text.charCodeAt(offset);
  if(match)return index;
 }
 return -1;
}

export function parseLightroomPreset(source:string):LightroomSettings{
 const text=source.replace(/^\uFEFF/,'').trimStart();
 if(text.startsWith('<'))return parseXmpPreset(text);
 if(/^(s\s*=|return)\s*\{/.test(text))return parseLrtemplate(text);
 throw new Error(invalidPreset);
}
