import {Platform,View} from 'react-native';
import {Button,Chips,Control,Group,ToggleRow,Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import type {CameraSession} from './use-camera-session';

export function exposureBias({device,ev}:CameraSession){
 return device?Math.max(device.minExposureBias,Math.min(device.maxExposureBias,ev??0)):0;
}

export type QuickShutter={on:boolean;change:(on:boolean)=>void};

/** The settings of the native camera. They belong to the session and are not stored, except the quick shutter. */
export function SessionControls({session,busy,manual,compatibility,switchCompatibility,quick}:{
 session:CameraSession;busy:boolean;/** Leaves the exposure to the camera while two photos are aligned. */manual:boolean;compatibility:boolean;switchCompatibility:()=>void;quick?:QuickShutter;
}){
 const t=useTranslation();
 const {device,iso,adjusting,started}=session;
 if(!device)return null;
 const controller=manual&&Platform.OS==='ios'&&device.supportsExposureLocking&&started?session.controller:undefined;
 return <>
  {controller&&controller.maxISO>0?<View pointerEvents={busy||adjusting?'none':'auto'}>
   <Chips items={['ISO Auto',...[50,100,200,400,800,1600,3200].filter(n=>n>=controller.minISO&&n<=controller.maxISO).map(n=>'ISO '+n)]}
    value={iso===undefined?'ISO Auto':'ISO '+iso} onChange={label=>session.changeIso(controller,label==='ISO Auto'?undefined:Number(label.slice(4)))}/>
  </View>:null}
  {iso===undefined&&device.supportsExposureBias&&device.maxExposureBias>device.minExposureBias&&manual?<View style={{width:'88%'}} pointerEvents={busy?'none':'auto'}>
   <Control name={t('Exposición de cámara')} min={device.minExposureBias} max={device.maxExposureBias} step={0.1} value={exposureBias(session)} format={v=>v.toFixed(1)+' EV'} onChange={session.setEv}/>
  </View>:null}
  {quick&&device.supportsSpeedQualityPrioritization?<Group>
   <ToggleRow title={t('Disparo rápido')} subtitle={t('Reduce la espera al disparar. Las fotos pueden perder algo de detalle y con flash no se aplica.')} value={quick.on} onChange={quick.change} divider={false}/>
  </Group>:null}
  {compatibility&&<Txt size={12}>{t('El perfil elegido se aplica después de capturar.')}</Txt>}
  {Platform.OS==='android'&&<Button secondary disabled={busy} onPress={switchCompatibility}>
   {t(compatibility?'Activar filtros en vivo':'Usar visor sin filtro')}
  </Button>}
 </>;
}
