export type Own=<T extends {dispose():void}>(resource:T)=>T;
export function withResources<T>(run:(own:Own)=>T){
 const resources:{dispose():void}[]=[];
 try{return run(resource=>{resources.push(resource);return resource;});}
 finally{for(const resource of resources.reverse())resource.dispose();}
}
