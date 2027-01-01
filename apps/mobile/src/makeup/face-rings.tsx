import {frameMapper} from '../masks/mask-geometry';
import {Press} from '../components/ui/press';
import type {Edit,Photo} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {uniforms} from '../render/shader';
import {C} from '../theme/theme';
import type {Face} from './face';
import {faceBox,personIndex} from './people';
import {usePeople} from './use-people';

export function FaceRings({photo,edit,width,height,selected,select}:{
 photo:Photo;edit:Edit;width:number;height:number;selected:Face;select:(face:Face)=>void;
}){
 const people=usePeople(photo.preview);
 const t=useTranslation();
 if(!people||people==='failed'||people.length<2)return null;
 const index=personIndex(people,selected);
 // Invert the preview shader's crop, rotation, reflection and perspective.
 const values=uniforms(edit,width,height,photo.width,photo.height);
 const map=frameMapper(values);
 const {geom:[,sy],geometry:[,original,,scale]}=values;
 return <>{people.map((face,i)=>{
  const box=faceBox(face);
  const [u,v]=map(box.x,box.y);
  const radius=Math.max(19,Math.max(box.width*original,box.height)*height*.61/(scale*sy));
  return <Press key={i} accessibilityRole="button" accessibilityLabel={t('Persona {number}',{number:i+1})}
   accessibilityState={{selected:i===index}} onPress={()=>select(face)}
   style={{position:'absolute',left:u*width-radius,top:v*height-radius,
    width:radius*2,height:radius*2,borderRadius:radius,borderWidth:i===index?2:1,borderColor:i===index?C.amber:'#ffffff99'}}/>;
 })}</>;
}
