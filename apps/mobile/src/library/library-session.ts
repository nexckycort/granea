import type {Library} from './library-codec';

export function librarySession(library:Library,recovered:boolean,dropped:number){
 return {
  entry:library.onboarded?'catalog':'welcome',
  persistence:recovered||dropped>0?'protect-backup':'checkpoint',
 } as const;
}

export function completeWelcome(library:Library):Library{
 return library.onboarded?library:{...library,onboarded:true};
}

export function photoFiles<T extends {uri:string;exists:boolean;delete:()=>void}>(){
 const pending=new Map<string,T>();
 return {
  track:(file:T)=>{pending.set(file.uri,file);return file;},
  finish:(keep:T[]=[])=>{
   for(const file of keep)pending.delete(file.uri);
   for(const file of pending.values()){try{if(file.exists)file.delete();}catch{}}
   pending.clear();
  },
 };
}
