import {Canvas,Image} from '@shopify/react-native-skia';
import {RotateCcw,X} from 'lucide-react-native';
import {useState,type ReactNode} from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { showDialog, Modal } from '../components/ui/dialog';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Button,Control,IconButton,Txt,s} from '../components/ui/ui';
import type {Photo} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';
import {findNegative} from './raw-files';
import {cameraSettings,exposureLimit,sameSettings,sliderToTemperature,temperatureToSlider,tintLimit,type Balance,type Negative} from './raw-model';
import {rawModule} from './raw-module';
import {useRawStudio} from './use-raw-studio';

type Props={photo:Photo;close:()=>void;save:(uri:string)=>Promise<void>};

/**
 * Develops the stored RAW file of a photo again. `save` receives a new temporary JPEG at full size,
 * deleted once it resolves, and must call `keepNegative(uri, copy)` after importing it so the copy can be
 * developed too. The RAW file and the current photo are only read.
 */
export function RawStudio({photo,close,save}:Props){
 const [negative]=useState(()=>findNegative(photo));
 if(!negative)return <Unavailable close={close} message="Esta foto no tiene un RAW guardado. Importa el archivo RAW para poder revelarlo de nuevo."/>;
 if(!rawModule())return <Unavailable close={close} message="Esta versión de Granea no incluye el revelado RAW."/>;
 return <Workspace negative={negative} close={close} save={save}/>;
}

function Frame({onClose,closing=true,action,children}:{onClose:()=>void;closing?:boolean;action?:ReactNode;children:ReactNode}){
 const t=useTranslation();
 return <Modal visible animationType="slide" onRequestClose={onClose}>
  <SafeAreaView style={s.screen}>
   <View style={styles.bar}><IconButton icon={X} label={t('Cerrar')} disabled={!closing} onPress={onClose}/><Txt weight="600">{t('Revelado RAW')}</Txt>{action??<View style={styles.spacer}/>}</View>
   {children}
  </SafeAreaView>
 </Modal>;
}

function Unavailable({close,message}:{close:()=>void;message:string}){
 const t=useTranslation();
 return <Frame onClose={close}><View style={styles.empty}><Txt color={C.muted} style={styles.centered}>{t(message)}</Txt></View></Frame>;
}

const stops=(value:number)=>(value>0?'+':'')+value.toFixed(1)+' EV';
const kelvin=(position:number)=>sliderToTemperature(position)+' K';

function Workspace({negative,close,save}:Omit<Props,'photo'>&{negative:Negative}){
 const t=useTranslation();
 const studio=useRawStudio(negative);
 const {settings,setSettings,image,recorded,error,saving,developing}=studio;
 const [area,setArea]=useState({width:0,height:0});
 const changed=!sameSettings(settings,negative.settings);
 const balance=settings.balance??recorded;
 const adjust=(change:Partial<Balance>)=>{if(balance)setSettings({...settings,balance:{...balance,...change}});};

 function leave(){
  if(saving)return;
  if(!changed){close();return;}
  showDialog(t('¿Descartar el revelado?'),t('La foto original no ha cambiado.'),[
   {text:t('Seguir revelando'),style:'cancel'},{text:t('Descartar'),style:'destructive',onPress:close},
  ]);
 }
 async function saveCopy(){
  try{await studio.save(save);}
  catch(failure){showDialog(t('No se pudo guardar la copia.'),failure instanceof Error&&failure.message?t(failure.message):undefined);return;}
  close();
 }
 const status=saving?t('Guardando a tamaño completo…'):error?t(error):developing?t('Revelando…'):t('Los cambios se aplican al RAW. La foto original se conserva.');
 return <Frame onClose={leave} closing={!saving} action={<Button style={styles.save} disabled={saving||!changed||error!==null} onPress={()=>void saveCopy()}>{t('Guardar copia')}</Button>}>
  <View style={styles.stage} accessible accessibilityRole="image" accessibilityLabel={t('Foto revelada')} onLayout={event=>setArea(event.nativeEvent.layout)}>
   {image?<Canvas style={styles.canvas}><Image image={image} fit="contain" x={0} y={0} width={area.width} height={area.height}/></Canvas>
    :error?null:<View style={styles.empty}><ActivityIndicator color={C.sand}/></View>}
  </View>
  <View style={styles.panel} pointerEvents={saving?'none':'auto'}>
   <View style={styles.status} accessibilityLiveRegion="polite">
    {image&&(saving||developing)?<ActivityIndicator size="small" color={C.amber}/>:null}
    <Txt size={13} color={error?C.danger:C.muted} style={styles.message}>{status}</Txt>
   </View>
   <Control name={t('Exposición')} min={-exposureLimit} max={exposureLimit} step={.1} value={settings.exposure} format={stops}
    onChange={value=>setSettings({...settings,exposure:Math.round(value*10)/10})}/>
   {balance?<>
    <View style={styles.balance}>
     <Txt size={14}>{t('Balance de blancos')}</Txt>
     <Txt size={13} color={C.muted}>{t(settings.balance?'Personalizado':'De la cámara')}</Txt>
    </View>
    <Control name={t('Temperatura')} min={0} max={100} step={.5} value={temperatureToSlider(balance.temperature)} resetValue={recorded?temperatureToSlider(recorded.temperature):50}
     format={kelvin} onChange={position=>adjust({temperature:sliderToTemperature(position)})}/>
    <Control name={t('Tinte')} min={-tintLimit} max={tintLimit} value={balance.tint} resetValue={recorded?.tint} onChange={tint=>adjust({tint})}/>
   </>:null}
   <Button secondary icon={RotateCcw} disabled={sameSettings(settings,cameraSettings)} onPress={()=>setSettings(cameraSettings)}>{t('Restablecer')}</Button>
  </View>
 </Frame>;
}

const styles=StyleSheet.create({
 bar:{height:56,paddingHorizontal:8,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
 spacer:{width:44},
 save:{minHeight:44},
 stage:{flex:1},
 canvas:{flex:1},
 empty:{flex:1,alignItems:'center',justifyContent:'center',padding:24},
 centered:{textAlign:'center'},
 panel:{paddingHorizontal:18,paddingTop:8,paddingBottom:6,gap:4},
 status:{flexDirection:'row',alignItems:'center',gap:8,minHeight:36},
 message:{flexShrink:1},
 balance:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',minHeight:28},
});
