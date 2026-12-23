import {requireOptionalNativeModule} from 'expo';
import {addEventListener,getLinkingURL} from 'expo-linking';
import {Platform} from 'react-native';
import {decodeArrivals,type Arrival} from './incoming';
import {sweepReceived,takeFromInbox} from './incoming-files';

type IncomingModule={
 receiving():boolean;
 take():unknown;
 addListener(event:'onChange',listener:()=>void):{remove():void};
};
let swept=false;

/** Reports photos sent by other apps, including those that arrived before JavaScript started. Returns the cleanup. */
export function watchIncoming(onArrivals:(arrivals:Arrival[])=>void,onReceiving:(receiving:boolean)=>void){
 if(Platform.OS==='ios'){
  if(!swept){swept=true;try{sweepReceived();}catch{}}
  const open=(url:string|null)=>{void takeFromInbox(url).then(arrival=>{if(arrival)onArrivals([arrival]);});};
  const subscription=addEventListener('url',({url})=>open(url));
  open(getLinkingURL());
  return ()=>subscription.remove();
 }
 // Missing in builds made before the module existed.
 const module=requireOptionalNativeModule<IncomingModule>('GraneaIncoming');
 if(!module)return ()=>{};
 const check=()=>{
  onReceiving(module.receiving());
  const arrivals=decodeArrivals(module.take());
  if(arrivals.length)onArrivals(arrivals);
 };
 const subscription=module.addListener('onChange',check);
 check();
 return ()=>subscription.remove();
}
