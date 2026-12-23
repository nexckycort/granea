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
 const {geom:[sx,sy,a,flip],geometry:[aspect,original,perspective,scale]}=uniforms(edit,width,height,photo.width,photo.height);
 return <>{people.map((face,i)=>{
  const box=faceBox(face);
  const x=(box.x-.5)*original/scale,y=(box.y-.5)/scale;
  const v=Math.sin(a)*x+Math.cos(a)*y;
  const u=(Math.cos(a)*x-Math.sin(a)*y)*flip/aspect/(1+perspective*v);
  const radius=Math.max(19,Math.max(box.width*original,box.height)*height*.61/(scale*sy));
  return <Press key={i} accessibilityRole="button" accessibilityLabel={t('Persona {number}',{number:i+1})}
   accessibilityState={{selected:i===index}} onPress={()=>select(face)}
   style={{position:'absolute',left:(.5+u/sx)*width-radius,top:(.5+v/sy)*height-radius,
    width:radius*2,height:radius*2,borderRadius:radius,borderWidth:i===index?2:1,borderColor:i===index?C.amber:'#ffffff99'}}/>;
 })}</>;
}
