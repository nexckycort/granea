import {View} from 'react-native';
import {Button,Segments,Txt} from '../components/ui/ui';
import {Press} from '../components/ui/press';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {exportReview} from './carousel';
import type {Board} from './composition';
import {allowedScales,type Scale} from './resolution';
import {ui} from './workspace-style';

export function ExportReview({board,scale,setScale,save,complete,saved,busy}:{
 board:Board;scale:Scale;setScale:(scale:Scale)=>void;save:()=>void;complete:(page:number)=>void;saved:number;busy:boolean;
}){
 const t=useTranslation();
 const {empty,first,enlarged,spare}=exportReview(board,scale);
 const scales=allowedScales(board.ratio);
 return <View style={ui.panel}>
  {first!==undefined&&<Press accessibilityRole="button" onPress={()=>complete(first)} style={{minHeight:44,justifyContent:'center'}}>
   <Txt color={C.amber}>{t('Espacios vacíos: {count} · Completar ↗',{count:empty})}</Txt>
  </Press>}
  {spare>0&&<Txt size={13} color={C.muted}>{t('Fotos en reserva que no se exportarán: {count}',{count:spare})}</Txt>}
  <Txt size={13} color={C.muted}>{t('Resolución')}</Txt>
  <Segments items={scales.map(item=>item+'x')} value={scale+'x'} onChange={value=>setScale(scales.find(item=>item+'x'===value)??scale)}/>
  {enlarged>0&&<Txt size={13} color={C.muted}>{t('Fotos que se ampliarán por encima de su resolución: {count}',{count:enlarged})}</Txt>}
  <Button disabled={busy} onPress={save}>{saved?t('Continuar desde la página {page}',{page:saved+1}):t('Guardar en el dispositivo')}</Button>
 </View>;
}
