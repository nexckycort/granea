import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {StyleSheet,useWindowDimensions} from 'react-native';
import Animated,{useAnimatedStyle,useSharedValue,withSpring,withTiming,type SharedValue} from 'react-native-reanimated';
import {scheduleOnRN} from 'react-native-worklets';
import {dur,ease,spring} from '../components/ui/motion';
import {useImageResult} from '../lib/image-cache';
import {C} from '../theme/theme';
import {libraryCovered} from './library-cover';

/** Place of a thumbnail in the window. */
export type Origin={x:number;y:number;width:number;height:number};
export type Flight={
 origin:Origin;
 /** 0 while the photo is still its thumbnail, 1 once it is in the editor. */
 progress:SharedValue<number>;
 /** Tells that the photo knows the way to its thumbnail. */
 aimed:()=>void;
};

/** Time in ms for a canvas to draw before the one it replaces goes away. */
export const settle={live:180,standIn:80};
/** A photo that cannot be measured or decoded must not leave the editor invisible. */
const patience=400;

/**
 * Carries a photo from its thumbnail in the library to the editor and back. The library stays visible
 * behind until the photo arrives. Without an origin the native screen transition does the work.
 */
export function useFlight(origin:Origin|undefined,picture:string|undefined){
 const [stage,setStage]=useState<'waiting'|'flying'|'landed'|'leaving'>(origin?'waiting':'landed');
 const [aim,setAim]=useState(false);
 const progress=useSharedValue(origin?0:1);
 const leaving=useRef(false);
 const {width}=useWindowDimensions();
 const [departed]=useState(width);
 const ready=useImageResult(origin?picture:undefined)!==undefined;
 const waiting=stage==='waiting';
 useEffect(()=>{
  if(!waiting)return undefined;
  const depart=()=>{
   if(leaving.current)return;
   const land=()=>{if(leaving.current)return;setStage('landed');libraryCovered.set(true);};
   setStage('flying');
   progress.set(withSpring(1,{...spring.gentle,overshootClamping:true},done=>{'worklet';if(done)scheduleOnRN(land);}));
  };
  const timer=setTimeout(depart,aim&&ready?settle.standIn:patience);
  return ()=>clearTimeout(timer);
 },[waiting,aim,ready,progress]);
 useEffect(()=>()=>libraryCovered.set(false),[]);
 function leave(done:()=>void){
  if(leaving.current)return;
  leaving.current=true;
  // After a turn of the phone the thumbnail is somewhere else.
  if(!origin||width!==departed){done();return;}
  libraryCovered.set(false);
  setStage('leaving');
  setTimeout(()=>progress.set(withTiming(0,{duration:dur.sheet,easing:ease.inOut},()=>{'worklet';scheduleOnRN(done);})),stage==='landed'?settle.standIn:0);
 }
 const aimed=useCallback(()=>setAim(true),[]);
 const flight=useMemo<Flight|undefined>(()=>origin&&{origin,progress,aimed},[origin,progress,aimed]);
 return {flight,landed:stage==='landed',leave,progress};
}

/** The dark room of the editor, which closes over the library while the photo travels. */
export function Backdrop({progress}:{progress:SharedValue<number>}){
 const style=useAnimatedStyle(()=>({opacity:progress.get()}));
 return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:C.bg},style]}/>;
}

/** Controls of the editor come in late and leave early, so the photo travels alone. */
export function useChrome(flight:Flight|undefined){
 return useAnimatedStyle(()=>({opacity:flight?Math.max(0,flight.progress.get()*2-1):1}));
}
