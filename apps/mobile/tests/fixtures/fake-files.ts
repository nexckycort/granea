/** In-memory expo-file-system with the calls the RAW, import and collage modules use. */
export const cache='file:///data/cache/',documents='file:///data/files/';
type Entry={text:string;lastModified:number;bytes?:Uint8Array};
export const disk=new Map<string,Entry>();
export const put=(uri:string,text='',lastModified=Date.now())=>{disk.set(uri,{text,lastModified});};
/** Set to make the next writes fail, as a full disk does. */
export const failure={write:false};

/** Changes to files made with the synchronous calls and `write`, with the bytes that crossed from JavaScript. */
export const changes:{kind:'write'|'copy'|'move';name:string;bytes:number}[]=[];

/** Files opened to read their metadata, in order. */
export const reads:string[]=[];
/** Files whose date was read, which is a native call each. */
export const dated:string[]=[];

type Part=string|{uri:string};
const join=(parts:Part[])=>parts.map(part=>typeof part==='string'?part:part.uri).reduce((path,part)=>path.replace(/\/$/,'')+'/'+part);
class FakeFile{
 uri:string;
 constructor(...parts:Part[]){this.uri=join(parts);}
 get name(){return this.uri.slice(this.uri.lastIndexOf('/')+1);}
 get exists(){return disk.has(this.uri);}
 get lastModified(){dated.push(this.uri);return this.entry().lastModified;}
 private entry(){const entry=disk.get(this.uri);if(!entry)throw new Error('missing '+this.uri);return entry;}
 /** Text entries stand for their Latin-1 bytes. */
 open(){
  const bytes=new Uint8Array(Buffer.from(this.entry().text,'latin1'));
  reads.push(this.uri);
  return {offset:0,size:bytes.length,close(){},readBytesSync:(length:number)=>bytes.slice(0,length),readBytes(length:number){return Promise.resolve(bytes.slice(this.offset,this.offset+length));}};
 }
 textSync(){return this.entry().text;}
 async text(){await Promise.resolve();return this.textSync();}
 async bytes(){await Promise.resolve();return this.entry().bytes??new TextEncoder().encode(this.entry().text);}
 create(){put(this.uri);}
 get size(){return this.entry().bytes?.length??this.entry().text.length;}
 delete(){this.entry();disk.delete(this.uri);}
 async write(value:string|Uint8Array){
  await Promise.resolve();
  if(failure.write)throw new Error('disk full');
  changes.push({kind:'write',name:this.name,bytes:value.length});
  disk.set(this.uri,{lastModified:Date.now(),...(typeof value==='string'?{text:value}:{text:'',bytes:value})});
 }
 copySync(to:FakeFile,options?:{overwrite?:boolean}){
  if(to.exists&&!options?.overwrite)throw new Error('exists');
  disk.set(to.uri,{...this.entry()});
  changes.push({kind:'copy',name:to.name,bytes:0});
 }
 moveSync(to:FakeFile,options?:{overwrite?:boolean}){
  if(to.exists&&!options?.overwrite)throw new Error('exists');
  disk.set(to.uri,this.entry());disk.delete(this.uri);
  changes.push({kind:'move',name:to.name,bytes:0});
 }
 writeSync(value:string){put(this.uri,value);}
 async copy(to:FakeFile,options?:{overwrite?:boolean}){
  const entry=this.entry();
  await Promise.resolve();
  if(to.exists&&!options?.overwrite)throw new Error('exists');
  disk.set(to.uri,{...entry});
 }
 async move(to:FakeFile,options?:{overwrite?:boolean}){await this.copy(to,options);disk.delete(this.uri);this.uri=to.uri;}
}
class FakeDirectory{
 uri:string;
 constructor(...parts:Part[]){this.uri=join(parts).replace(/\/$/,'')+'/';}
 get exists(){return [...disk.keys()].some(uri=>uri.startsWith(this.uri));}
 create(){}
 list(){
  const names=[...disk.keys()].filter(uri=>uri.startsWith(this.uri)).map(uri=>uri.slice(this.uri.length));
  const folders=new Set(names.filter(name=>name.includes('/')).map(name=>name.slice(0,name.indexOf('/'))));
  return [...names.filter(name=>!name.includes('/')).map(name=>new FakeFile(this.uri+name)),...[...folders].map(name=>new FakeDirectory(this.uri+name))];
 }
}
export const fakeFileSystem={FileMode:{ReadOnly:'r'},File:FakeFile,Directory:FakeDirectory,Paths:{cache:{uri:cache},document:{uri:documents}}};
