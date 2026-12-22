/** In-memory expo-file-system with the calls the RAW modules use. */
export const cache='file:///data/cache/',documents='file:///data/files/';
type Entry={text:string;lastModified:number};
export const disk=new Map<string,Entry>();
export const put=(uri:string,text='',lastModified=Date.now())=>{disk.set(uri,{text,lastModified});};
/** Set to make the next writes fail, as a full disk does. */
export const failure={write:false};

type Part=string|{uri:string};
const join=(parts:Part[])=>parts.map(part=>typeof part==='string'?part:part.uri).reduce((path,part)=>path.replace(/\/$/,'')+'/'+part);
class FakeFile{
 uri:string;
 constructor(...parts:Part[]){this.uri=join(parts);}
 get name(){return this.uri.slice(this.uri.lastIndexOf('/')+1);}
 get exists(){return disk.has(this.uri);}
 get lastModified(){return this.entry().lastModified;}
 private entry(){const entry=disk.get(this.uri);if(!entry)throw new Error('missing '+this.uri);return entry;}
 textSync(){return this.entry().text;}
 delete(){this.entry();disk.delete(this.uri);}
 async write(text:string){await Promise.resolve();if(failure.write)throw new Error('disk full');put(this.uri,text);}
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
 constructor(...parts:Part[]){this.uri=join(parts)+'/';}
 get exists(){return [...disk.keys()].some(uri=>uri.startsWith(this.uri));}
 create(){}
 list(){return [...disk.keys()].filter(uri=>uri.startsWith(this.uri)&&!uri.slice(this.uri.length).includes('/')).map(uri=>new FakeFile(uri));}
}
export const fakeFileSystem={File:FakeFile,Directory:FakeDirectory,Paths:{cache:{uri:cache},document:{uri:documents}}};
