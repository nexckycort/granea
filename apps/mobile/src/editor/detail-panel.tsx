import {ScrollView} from 'react-native';
import {Control,Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {fitsSpatialBudget} from '../layers/layers';
import {eyeSharpness} from '../makeup/person-edit';
import {C} from '../theme/theme';
import {AdjustmentSlider} from './adjustment-slider';
import {neutralCleanup,setCleanup} from './cleanup';
import type {Edit} from './model';

export function DetailPanel({edit,change}:{edit:Edit;change:(delta:Partial<Edit>)=>void}){
 const t=useTranslation();
 const {dehaze,noise}=edit.cleanup??neutralCleanup;
 return <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{gap:4,paddingBottom:12}}>
  <AdjustmentSlider field="clarity" name={t('Claridad')} value={edit.clarity} change={change} min={-100} max={100}/>
  {edit.composition?<Txt size={12} color={C.muted}>{t('Quitar neblina no está disponible con composiciones de dos fotos.')}</Txt>:
   <Control name={t('Quitar neblina')} value={dehaze} resetValue={0} onChange={value=>change({cleanup:setCleanup(edit.cleanup,{dehaze:value})})}/>}
  <AdjustmentSlider field="sharpness" name={t('Nitidez')} value={edit.sharpness} change={change} min={0} max={100}/>
  {!noise&&!fitsSpatialBudget(edit.layers??[],eyeSharpness(edit),1,edit.lens)?<Txt size={12} color={C.muted}>{t('Desactiva un efecto espacial para reducir el ruido.')}</Txt>:
   <Control name={t('Reducir ruido')} value={noise} min={0} resetValue={0} onChange={value=>change({cleanup:setCleanup(edit.cleanup,{noise:value})})}/>}
  <AdjustmentSlider field="blur" name={t('Desenfoque')} value={edit.blur} change={change} min={0} max={100}/>
 </ScrollView>;
}
