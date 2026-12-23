import {usePhotoPicker} from './photo-picker';
import {PrintArt} from './board-view';
import {useState} from 'react';
import {ScrollView,View} from 'react-native';
import {Press} from '../components/ui/press';
import {Button,Chips,Control,Segments,Sheet} from '../components/ui/ui';
import {C} from '../theme/theme';
import {useTranslation} from '../i18n/language-provider';
import type {Background} from './composition';
import type {Picture} from './layout';

const palette=['#ffffff','#000000',C.paper,'#ffccd4','#ffdcb8','#f7edbb','#c5e3d5','#c7e0f5','#d9cff2'];
export function BackgroundSheet({ratio,pages,initial,continuous,close,apply,own,track,fail}:{
 ratio:number;pages:number;initial?:Background;continuous:boolean;close:()=>void;apply:(value:Background,all:boolean)=>void;own:(picture:Picture)=>Promise<Picture>;track:(uri:string)=>void;fail:(error:unknown)=>void;
}){
 const t=useTranslation();
 const picker=usePhotoPicker(track);
 const [all,setAll]=useState(continuous);
 const [image,setImage]=useState(!!initial?.photo);
 const [photo,setPhoto]=useState(initial?.photo);
 const [color,setColor]=useState(initial?.color??C.paper);
 const [busy,wait]=useState(false);
 const aspect=ratio*(all?pages:1),width=Math.min(260,110*aspect),height=width/aspect;
 const scope=['Esta página','Todo el lienzo'] as const;
 const tabs=['Color','Imagen'] as const;
 async function choose(){
  wait(true);
  try{const [result]=await picker.choose();if(result)setPhoto(await own(result));}catch(error){fail(error);}finally{wait(false);}
 }
 return <Sheet visible title={t('Fondo')} onClose={close}>
  <ScrollView contentContainerStyle={{gap:12}}>
   <Segments items={scope} value={scope[all?1:0]} onChange={v=>setAll(v===scope[1])}/>
   <Chips items={tabs} value={tabs[image?1:0]} onChange={v=>setImage(v===tabs[1])}/>
   {image?<>
    <Button secondary disabled={busy} onPress={()=>void choose()}>{t(photo?'Reemplazar':'Agregar foto')}</Button>
    {photo&&<>
     <View style={{width,height,alignSelf:'center'}}><PrintArt item={{x:0,y:0,width,height,angle:0,frame:0,photo}} scale={1}/></View>
     <Control name={t('Ampliación')} value={photo.zoom*100} min={100} max={300} onChange={v=>setPhoto({...photo,zoom:v/100})}/>
     <Control name={t('Posición horizontal')} value={photo.horizontal*100} onChange={v=>setPhoto({...photo,horizontal:v/100})}/>
     <Control name={t('Posición vertical')} value={photo.vertical*100} onChange={v=>setPhoto({...photo,vertical:v/100})}/>
    </>}
   </>:<>
    <View style={{backgroundColor:color,height:30,borderRadius:8}}/>
    <ScrollView horizontal contentContainerStyle={{gap:8}}>
     {palette.map(c=><Press key={c} accessibilityRole="button" accessibilityLabel={c} onPress={()=>setColor(c)}
      accessibilityState={{selected:c===color}} style={{width:44,height:44,borderRadius:22,backgroundColor:c,borderWidth:2,borderColor:c===color?C.amber:C.line}}/>)}
    </ScrollView>
    {['R','G','B'].map((label,i)=>{
     const start=1+i*2;
     return <Control key={label} name={label} min={0} max={255} value={parseInt(color.slice(start,start+2),16)}
      onChange={v=>setColor(color.slice(0,start)+Math.round(v).toString(16).padStart(2,'0')+color.slice(start+2))}/>;
    })}
   </>}
   <Button disabled={busy||(image&&!photo)} onPress={()=>apply({color,photo:image?photo:undefined},all)}>{t('Listo')}</Button>
  </ScrollView>
  {picker.sheet}
 </Sheet>;
}
