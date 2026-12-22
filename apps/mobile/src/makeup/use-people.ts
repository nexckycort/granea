import {useEffect,useState} from 'react';
import {detectPeople} from './use-face-scans';
import type {Face} from './face';

// The last scan is kept so switching between the eye and makeup panels does not repeat it.
let latest:{uri:string;people:Promise<Face[]>}|undefined;

function scan(uri:string){
 if(latest?.uri===uri)return latest.people;
 const people=detectPeople(uri);
 latest={uri,people};
 // A failed scan is forgotten, so opening the panel again retries it.
 people.catch(()=>{if(latest?.people===people)latest=undefined;});
 return people;
}

/** Everyone in the photo at `uri`, `undefined` while scanning, or `'failed'`. */
export function usePeople(uri:string|undefined):Face[]|'failed'|undefined{
 const [state,setState]=useState<{uri:string;people:Face[]|'failed'}>();
 useEffect(()=>{
  if(!uri)return;
  let active=true;
  scan(uri).then(people=>{if(active)setState({uri,people});},error=>{
   console.warn('Granea: people scan failed',error instanceof Error?error.message:error);
   if(active)setState({uri,people:'failed'});
  });
  return()=>{active=false;};
 },[uri]);
 return state&&state.uri===uri?state.people:undefined;
}
