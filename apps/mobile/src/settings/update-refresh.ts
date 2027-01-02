/** Returning from a picker or a permission dialog also counts as a return, so checks keep this distance. */
export const updateCheckInterval=30*60_000;

/** Looks for updates on returns to the foreground. Expo already looks once per launch, so the first wait starts there. */
export function createUpdateRefresh(check:()=>Promise<unknown>,now:()=>number=Date.now){
 let checkedAt=now();
 let running=false;
 return async()=>{
  const age=now()-checkedAt;
  // A clock that went back makes the age unknown.
  if(running||(age>=0&&age<updateCheckInterval))return;
  running=true;
  checkedAt=now();
  // Being offline is normal. The next return or launch tries again.
  try{await check();}catch{}finally{running=false;}
 };
}

/** Restarts into a downloaded update once the photo being developed and the library are safe on disk. */
export async function restartToUpdate({hold,save,reload}:{hold:()=>Promise<()=>void>;save:()=>Promise<unknown>;reload:()=>Promise<void>}){
 const resume=await hold();
 try{
  await save();
  await reload();
 }catch(error){
  resume();
  throw error;
 }
}
