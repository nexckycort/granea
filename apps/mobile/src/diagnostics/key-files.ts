type KeyFile={exists:boolean;textSync:()=>string;write:(text:string)=>unknown;delete:()=>void};

/** Key and value storage for Nexo, with one file per key. */
export const createKeyFiles=(fileFor:(name:string)=>KeyFile)=>{
 const at=(key:string)=>fileFor(encodeURIComponent(key)+'.json');
 return {
  getItem:(key:string)=>{const file=at(key);return file.exists?file.textSync():null;},
  setItem:async(key:string,value:string)=>{await at(key).write(value);},
  removeItem:(key:string)=>{const file=at(key);if(file.exists)file.delete();},
 };
};
