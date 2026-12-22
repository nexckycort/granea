/** Callers share the resource until the returned promise settles, including on failure. */
export function createQueue(){
 let tail=Promise.resolve();
 return <T,>(task:()=>Promise<T>)=>{
  const result=tail.then(task);
  tail=result.then(()=>{},()=>{});
  return result;
 };
}
