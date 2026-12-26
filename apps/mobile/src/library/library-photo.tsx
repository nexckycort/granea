import {memo} from 'react';
import {depthOf} from '../lens/depth';
import {Thumbnail} from './thumbnail';
import {PhotoTile} from './photo-tile';
import {PhotoRender} from '../render/engine';
import {Txt} from '../components/ui/ui';
import {C} from '../theme/theme';
import type {Origin} from '../editor/flight';
import type {Photo} from '../editor/model';

/**
 * One numbered frame of the roll, albums and favorites. `press` and `select` receive the photo,
 * so a list can pass the same functions to every frame and only the frames that change are drawn again.
 */
export const LibraryPhoto=memo(function LibraryPhoto({photo:p,index,width,selecting,checked,press,select,label}:{
 label?:string;photo:Photo;index:number;width:number;selecting:boolean;checked:boolean;
 press:(photo:Photo,from?:Origin)=>void;select?:(photo:Photo)=>void;
}){
 const height=width*1.18;
 return <PhotoTile name={label??p.name} selecting={selecting} checked={checked} style={{width,height}}
  press={from=>press(p,from)} select={select&&(()=>select(p))}
  footer={<Txt size={10} color={C.black} style={{paddingVertical:5,fontVariant:['tabular-nums']}}>{String(index+1).padStart(2,'0')}{p.favorite?'  ♥':''}</Txt>}>
  {p.history.length>1?<PhotoRender uri={p.thumb??p.preview} fallback={p.preview} face={p.face} depth={depthOf(p)} edit={p.edit} width={width} height={height} sourceW={p.width} sourceH={p.height}/>:<Thumbnail photo={p} style={{width,height}}/>}
 </PhotoTile>;
});
