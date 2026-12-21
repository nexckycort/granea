import {useLayoutEffect,useRef} from 'react';

/** Keeps a ref pointing at the latest committed value, for long-lived callbacks such as native listeners. */
export function useLatest<T>(value:T){
 const ref=useRef(value);
 useLayoutEffect(()=>{ref.current=value;});
 return ref;
}
