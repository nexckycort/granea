import {depthOf} from '../lens/depth';
import {useState} from 'react';
import {ActivityIndicator,FlatList,View,useWindowDimensions} from 'react-native';
import {Press} from '../components/ui/press';
import {Button,Segments,Sheet,Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {useCatalog} from '../library/catalog-provider';
import {PhotoRender} from '../render/engine';
import {C} from '../theme/theme';
import type {Photo} from '../editor/model';
import type {Picture} from './layout';
import {selectedPhotos} from './photo-source';
import {pickPictures,preparePicture} from './save';

type Request={edit?:()=>void;multiple:boolean;resolve:(photos:Picture[])=>void;reject:(error:unknown)=>void};
export function usePhotoPicker(track:(uri:string)=>void){
 const [request,set]=useState<Request>();
 function choose(multiple=false,edit?:()=>void){
  return new Promise<Picture[]>((resolve,reject)=>set({multiple,resolve,reject,edit}));
 }
 return {choose,sheet:request?<Picker request={request} track={track} close={()=>set(undefined)}/>:null};
}

function Picker({request,track,close}:{request:Request;track:(uri:string)=>void;close:()=>void}){
 const {db}=useCatalog();
 const t=useTranslation();
 const tabs=['Mi biblioteca','Dispositivo'] as const;
 const [tab,change]=useState<typeof tabs[number]>(tabs[0]);
 const [ids,select]=useState<string[]>([]);
 const [actions,showActions]=useState(!!request.edit);
 const [busy,wait]=useState(false);
 const {width,height}=useWindowDimensions();
 const size=Math.floor((width-50)/3);
 async function accept(photos?:Photo[]){
  if(busy)return;
  wait(true);
  try{
   if(!photos){
    const picked=await pickPictures(request.multiple?0:1,track);
    if(!picked.length){wait(false);return;}
    request.resolve(picked);
   }else{
    const result:Picture[]=[];
    for(const p of photos)result.push(await preparePicture(p,track));
    request.resolve(result);
   }
  }catch(error){request.reject(error);}
  close();
 }
 return <Sheet visible title={t(actions?'Opciones de foto':'Seleccionar fotos')} onClose={()=>{if(!busy){request.resolve([]);close();}}}>
  {actions?<View style={{gap:8}}>
   <Button onPress={()=>{request.resolve([]);close();request.edit?.();}}>{t('Editar foto')}</Button>
   <Button secondary onPress={()=>showActions(false)}>{t('Cambiar foto')}</Button>
  </View>:<View style={{gap:12}}>
   <Segments items={tabs} value={tab} onChange={change}/>
   {busy?<ActivityIndicator color={C.amber}/>:tab==='Dispositivo'?
    <Button onPress={()=>void accept()}>{t('Desde el dispositivo')}</Button>:<>
    <FlatList style={{height:height*.45}} data={db.photos} numColumns={3} keyExtractor={p=>p.id}
     initialNumToRender={9} windowSize={4} columnWrapperStyle={{gap:4}} renderItem={({item:p})=>{
      const order=ids.indexOf(p.id);
      return <Press accessibilityRole="button" accessibilityLabel={p.name} accessibilityState={{selected:order>=0}}
       style={{marginBottom:4,width:size,height:size,backgroundColor:C.surface}}
       onPress={()=>request.multiple?select(old=>old.includes(p.id)?old.filter(id=>id!==p.id):[...old,p.id]):void accept([p])}>
       <PhotoRender uri={p.thumb??p.preview} fallback={p.preview} edit={p.edit} face={p.face} depth={depthOf(p)} width={size} height={size} sourceW={p.width} sourceH={p.height}/>
       {order>=0&&<View style={{position:'absolute',right:5,top:5,borderRadius:14,minWidth:26,height:26,alignItems:'center',justifyContent:'center',backgroundColor:C.amber}}><Txt color={C.black}>{order+1}</Txt></View>}
      </Press>;
     }}/>
    {request.multiple&&<Button disabled={!ids.length} onPress={()=>void accept(selectedPhotos(db.photos,ids))}>{t('Agregar fotos')} ({ids.length})</Button>}
   </>}
  </View>}
 </Sheet>;
}
