// Once the system chooser opens, another process may still need the file.
export function temporaryOutput(remove:()=>void){
 let owner:'renderer'|'system'|'released'='renderer';
 return {
  handOff(){owner='system';},
  release(){
   if(owner!=='renderer')return;
   owner='released';
   try{remove();}catch{}
  },
 };
}
