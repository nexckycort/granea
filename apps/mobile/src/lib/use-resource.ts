import {useEffect,useState} from 'react';

type Resource<T>={kind:'loading'}|{kind:'ready';value:T}|{kind:'failed'};

export function useResource<T>(load:()=>Promise<T>){
 const [state,set]=useState<Resource<T>>({kind:'loading'});
 useEffect(()=>{
  let active=true;
  load().then(value=>{if(active)set({kind:'ready',value});},()=>{if(active)set({kind:'failed'});});
  return ()=>{active=false;};
 },[load]);
 return state;
}
