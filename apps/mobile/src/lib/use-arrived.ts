import {useNavigation} from 'expo-router';
import {useEffect,useState} from 'react';

/** Longer than any screen transition, for platforms or settings that report none. */
const patience=450;

/** Turns true once the transition into this screen has ended, so heavy content does not compete with it. */
export function useArrived(){
 const navigation=useNavigation();
 const [arrived,setArrived]=useState(false);
 useEffect(()=>{
  const done=()=>setArrived(true);
  const timer=setTimeout(done,patience);
  const remove=navigation.addListener('transitionEnd' as never,done as never);
  return ()=>{clearTimeout(timer);remove();};
 },[navigation]);
 return arrived;
}
