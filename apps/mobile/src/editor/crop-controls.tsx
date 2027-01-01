import {View} from 'react-native';
import {RotateCcw,FlipHorizontal2,Undo2,SplitSquareHorizontal} from 'lucide-react-native';
import {cropChoices} from '../camera/capture-format';
import {IconButton,Chips} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {AdjustmentSlider} from './adjustment-slider';
import type {Edit} from './model';

type Props={edit:Edit;captured?:string;change:(patch:Partial<Edit>)=>void;compare:()=>void};

export function CropControls({edit,captured,change,compare}:Props){
 const t=useTranslation();
 const crops=cropChoices(edit.crop,captured);
 const frame=edit.cropFrame;
 function rotate(){
  const rotation=(edit.rotation+90)%360;
  if(!frame)return change({rotation});
  const {x,y,w,h}=frame;
  const cropFrame=edit.flip?{x:y,y:Math.max(0,1-x-w),w:h,h:w}:{x:Math.max(0,1-y-h),y:x,w:h,h:w};
  const crop=edit.crop.split(':').reverse().join(':');
  change({rotation,cropFrame,crop});
 }
 return <>
  <Chips items={crops.items} value={crops.value} onChange={label=>change({crop:crops.crop(label),cropFrame:label==='Libre'?frame:undefined})}/>
  <AdjustmentSlider field="straighten" name={t('Enderezar')} value={edit.straighten} change={change} min={-45} max={45} format={v=>v.toFixed(0)+'°'}/>
  <AdjustmentSlider field="perspective" name={t('Perspectiva')} value={edit.perspective} change={change} min={-45} max={45}/>
  <View style={{flexDirection:'row',justifyContent:'space-around'}}>
   <IconButton icon={RotateCcw} label={t('Rotar 90 grados')} onPress={rotate}/>
   <IconButton icon={FlipHorizontal2} label={t('Voltear')} onPress={()=>change({flip:!edit.flip,cropFrame:frame&&{...frame,x:Math.max(0,1-frame.x-frame.w)}})}/>
   <IconButton icon={SplitSquareHorizontal} label={t('Comparar antes y después')} onPress={compare}/>
   <IconButton icon={Undo2} label={t('Restablecer recorte')} onPress={()=>change({rotation:0,flip:false,crop:'Libre',cropFrame:undefined,straighten:0,perspective:0})}/>
  </View>
 </>;
}
