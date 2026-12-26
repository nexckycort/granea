import {useMemo} from 'react';
import {View} from 'react-native';
import {Press} from '../components/ui/press';
import {Title,Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {BoardView} from './board-view';
import {automaticCarousel} from './carousel';
import {dimensions,type Board,type Ratio} from './composition';
import type {Picture} from './layout';

export function AutomaticCard({selection,ratio,begin,width,disabled}:{
 selection:Picture[];ratio:Ratio;begin:(board:Board)=>void;width:number;disabled:boolean;
}){
 const t=useTranslation();
 const board=useMemo(()=>automaticCarousel(selection,ratio),[selection,ratio]);
 const pages=Math.min(board.pages,3);
 const sample={...board,pages,items:board.items.filter(item=>item.x<pages*dimensions[ratio][0])};
 return <Press accessibilityRole="button" disabled={disabled} onPress={()=>begin(board)}
  style={{width,alignSelf:'center',padding:12,borderRadius:18,gap:7,backgroundColor:C.raised}}>
  <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
   <Title size={21}>{t('Carrusel automático')}</Title>
   <Txt size={13} color={C.amber}>{t(board.pages===1?'{count} página':'{count} páginas',{count:board.pages})} ↗</Txt>
  </View>
  <View pointerEvents="none" style={{borderRadius:9,overflow:'hidden',alignSelf:'center'}}>
   <BoardView board={sample} width={Math.min((width-24)/pages,150)}/>
  </View>
  <Txt size={13} color={C.muted}>{t('Conserva el orden y adapta las celdas para recortar menos.')}</Txt>
 </Press>;
}
