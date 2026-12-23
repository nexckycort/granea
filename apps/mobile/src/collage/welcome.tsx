import {router} from 'expo-router';
import {useResource} from '../lib/use-resource';
import {useState} from 'react';
import {ScrollView,StyleSheet,View,useWindowDimensions} from 'react-native';
import {Press} from '../components/ui/press';
import {ChevronRight} from 'lucide-react-native';
import {Button,Header,Title,Txt,s} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {assetFile} from '../lib/asset-file';
import {images} from '../lib/images';
import {C} from '../theme/theme';
import {designs,formats,start,type Design,type Format,type Picture} from './layout';
import {Paper} from './paper';

async function loadExamples():Promise<Picture[]>{
 const files=await Promise.all([images.coast,images.flowers,images.mountain,images.portrait].map(assetFile));
 return files.map(({uri})=>({uri,preview:uri,zoom:1,horizontal:0,vertical:0}));
}

export function Welcome({begin}:{begin:(format:Format,design:Design)=>void}){
 const t=useTranslation();
 const [design,setDesign]=useState<Design>();
 const resource=useResource(loadExamples);
 const examples=resource.kind==='ready'?resource.value:[];
 const width=Math.min(170,useWindowDimensions().width*.33);
 return <View style={s.screen}>
  <Header title={design?t('Formato'):t('Collages')} back={()=>design?setDesign(undefined):router.back()}/>
  <ScrollView contentContainerStyle={styles.list}>
   {design?formats.map((format,i)=><Press key={format} accessibilityRole="button" style={styles.item} onPress={()=>begin(format,design)}>
    <View style={styles.symbol}>
     {format==='Carrusel'?<View style={styles.behind}/>:null}
     <View style={[styles.format,{aspectRatio:format==='Historia'?9/16:4/5}]}/>
    </View>
    <View style={s.screen}><Title size={29}>{t(format)}</Title><Txt size={12} color={C.muted}>{i===0?t('4:5 · Una página'):i===1?t('4:5 · Varias páginas'):t('9:16 · Una o varias páginas')}</Txt></View>
    <ChevronRight color={C.muted}/>
   </Press>):<>
    <Button onPress={()=>setDesign(designs[0])}>{t('Crear collage')}</Button>
    {designs.map((name,i)=><Press key={name} accessibilityRole="button" onPress={()=>setDesign(name)} style={styles.item}>
     <Paper page={0} width={width} project={{...start('Post',name),photos:examples.slice(0,i+1)}}/>
     <Title size={25} style={{flex:1}}>{t(name)}</Title>
     <ChevronRight color={C.muted} size={19}/>
    </Press>)}
   </>}
  </ScrollView>
 </View>;
}
const styles=StyleSheet.create({
 list:{padding:18,gap:14},
 item:{flexDirection:'row',gap:16,alignItems:'center',paddingVertical:10,borderBottomWidth:1,borderColor:C.line},
 symbol:{width:66,height:82,alignItems:'center',justifyContent:'center'},
 format:{height:62,backgroundColor:C.paper,borderRadius:4,borderWidth:2,borderColor:C.bg},
 behind:{position:'absolute',height:58,width:45,borderRadius:4,backgroundColor:C.amber,right:0,top:5},
});
