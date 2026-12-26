import {useCallback} from 'react';
import {LibraryPhoto} from './library-photo';
import {useLatest} from '../lib/use-latest';
import type {Origin} from '../editor/flight';
import type {Photo} from '../editor/model';

export const photoKey=(photo:Photo)=>photo.id;

type Cells={
 width:number;selecting:boolean;
 /** Ids of the marked photos. Keep the same set while the marks do not change. */
 marked:ReadonlySet<string>;
 press:(photo:Photo,from?:Origin)=>void;
 select?:(photo:Photo)=>void;
};

/**
 * `renderItem` of a grid of library photos. Every frame gets the same handlers on each render,
 * so marking a photo redraws only that frame, and a render that changes nothing here leaves the list alone.
 */
export function usePhotoCells({width,selecting,marked,press,select}:Cells){
 const latest=useLatest({press,select});
 const onPress=useCallback((photo:Photo,from?:Origin)=>latest.current.press(photo,from),[latest]);
 const onSelect=useCallback((photo:Photo)=>latest.current.select?.(photo),[latest]);
 const hold=select?onSelect:undefined;
 return useCallback(({item,index}:{item:Photo;index:number})=><LibraryPhoto photo={item} index={index} width={width}
  selecting={selecting} checked={marked.has(item.id)} press={onPress} select={hold}/>,[width,selecting,marked,onPress,hold]);
}
