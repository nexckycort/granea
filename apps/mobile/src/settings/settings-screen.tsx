import Constants from 'expo-constants';
import { useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { showDialog } from '../components/ui/dialog';
import { Archive, Check, Code2, Download, History, Info, Palette, SettingsIcon, Trash2 } from 'lucide-react-native';
import { C } from '../theme/theme';
import { defaults, type Settings } from '../editor/model';
import { clearPreservedData, hasPreservedData } from '../library/storage';
import { Brand, Control, Group, Header, Row, Segments, Toggle, Txt, s } from '../components/ui/ui';
import { useLanguage, useTranslation } from '../i18n/language-provider';

const version='v'+(Constants.expoConfig?.version??'');

export type SettingsRoute = 'settings' | 'preferences' | 'color' | 'exportSettings' | 'about' | 'license';

export function SettingsScreen(props: {
  screen: SettingsRoute;
  settings: Settings;
  setPref: (value: Partial<Settings>) => void;
  goBack: () => void;
  setScreen: (screen: SettingsRoute) => void;
  openHistory: () => void;
  openBackup: () => void;
}) {
 const t = useTranslation();
 const language = useLanguage();
 const { screen, settings, setPref, goBack, setScreen, openHistory, openBackup } = props;
 const [preserved, setPreserved] = useState(hasPreservedData);
 const confirmClear = () => showDialog(t('Eliminar copias de recuperación'), t('Revisa tu biblioteca antes de continuar. Esta acción no se puede deshacer.'), [
  { text: t('Cancelar'), style: 'cancel' },
  { text: t('Eliminar'), style: 'destructive', onPress: () => {
   try { clearPreservedData(); setPreserved(false); }
   catch (error) { showDialog(t('Eliminar copias de recuperación'), error instanceof Error ? error.message : String(error)); }
  } },
 ]);
  const title={settings:'Configuración',preferences:'Preferencias',color:'Gestión del color',exportSettings:'Exportación',about:'Acerca de Granea',license:'Código abierto'}[screen];
  return <View style={s.screen}><Header title={t(title)} back={goBack}/><ScrollView contentContainerStyle={{padding:18,gap:17}}>
  {screen==='settings'&&<><Group><Row title={t('Preferencias')} chevron icon={SettingsIcon} onPress={()=>setScreen('preferences')}/><Row title={t('Gestión del color')} chevron icon={Palette} onPress={()=>setScreen('color')}/><Row title={t('Exportación')} chevron icon={Download} onPress={()=>setScreen('exportSettings')}/><Row title={t('Copia de seguridad')} chevron icon={Archive} onPress={openBackup}/><Row title={t('Historial de edición')} chevron icon={History} onPress={openHistory}/><Row title={t('Acerca de Granea')} chevron icon={Info} onPress={()=>setScreen('about')}/><Row title={t('Código abierto')} chevron icon={Code2} onPress={()=>setScreen('license')} divider={false}/></Group><View style={{marginTop:30}}><Brand size={27}/><Txt size={12} color={C.muted}>{version} · {t('De evuo.')}</Txt></View></>}
  {screen==='preferences'&&<><Txt weight="600">{t('Ajustes generales')}</Txt><Group><Row title={t('Idioma')} chevron right={<Txt color={C.muted}>{language==='es'?'Español':'English'}</Txt>} onPress={()=>{void Linking.openSettings();}}/><Row title={t('Mostrar información de la foto')} right={<Toggle value={settings.info} onChange={info=>setPref({info})}/>}/><Row title={t('Respuesta háptica')} right={<Toggle value={settings.haptics} onChange={haptics=>setPref({haptics})}/>}/></Group><Txt size={12} color={C.muted}>{t('Las fotos y los presets se guardan en este dispositivo.')}</Txt>{preserved&&<Group><Row title={t('Eliminar copias de recuperación')} subtitle={t('Granea guardó una copia de datos que no pudo leer y pausó la limpieza de archivos.')} icon={Trash2} danger onPress={confirmClear}/></Group>}</>}
  {screen==='color'&&<><Txt weight="600">{t('Perfil de color')}</Txt><Group><Row title={t('sRGB (recomendado)')} right={<Check size={18} color={C.sand}/>}/></Group><Txt size={13} color={C.muted}>{t('El motor de esta versión trabaja en sRGB con exportación de 8 bits. Display P3, Adobe RGB y 16 bits aún no están disponibles.')}</Txt><Txt weight="600">{t('Profundidad de color')}</Txt><Group><Row title={t('8 bits por canal')} right={<Check size={18} color={C.sand}/>}/></Group></>}
  {screen==='exportSettings'&&<ExportConfig value={settings} change={setPref}/>}
  {screen==='about'&&<><View style={{alignItems:'center',gap:12,padding:24}}><Brand size={54}/><Txt>{version}</Txt><Txt color={C.muted} style={{textAlign:'center'}}>{t('Editor de fotos libre y de código abierto. Sin suscripción, sin anuncios y sin marca de agua.')}</Txt></View><Group><Row title={t('Licencia')} chevron icon={Code2} right={<Txt color={C.muted}>MIT</Txt>} onPress={()=>setScreen('license')}/><Row title={t('Privacidad')} chevron icon={Info} onPress={()=>showDialog(
    t('Privacidad'),
    t('Granea no tiene backend, cuenta, anuncios ni telemetría. Tus fotos se guardan localmente.'),
    [
      {text:t('Cerrar'),style:'cancel'},
      {text:t('Política de privacidad'),onPress:()=>{void Linking.openURL('https://github.com/nexckycort/granea/blob/main/apps/mobile/store/privacy.md');}},
    ],
  )}/></Group></>}
  {screen==='license'&&<><Brand size={33}/><Txt weight="600">{t('Licencia MIT')}</Txt><Txt color={C.muted}>{t('El código fuente de Granea se entrega bajo la licencia MIT. Conserva el aviso de copyright y la licencia cuando redistribuyas el software. Las dependencias conservan sus propias licencias.')}</Txt><Group><Row title="Expo + React Native"/><Row title="React Native Skia"/><Row title="Lucide Icons"/><Row title="React Native SVG"/></Group></>}
  </ScrollView></View>;
 }

export function ExportConfig({ value, change }: { value: Settings; change: (value: Partial<Settings>) => void }) {
 const t = useTranslation();
 return <View style={{gap:19}}><View style={{gap:9}}><Txt weight="600" size={14}>{t('Formato')}</Txt><Segments items={['JPEG','PNG']} value={value.format} onChange={format=>change({format})}/></View><View style={{gap:9}}><Txt weight="600" size={14}>{t('Resolución')}</Txt><Segments items={['Original','4K','Alta','Media','1080 px']} value={value.size} onChange={size=>change({size})}/><Txt size={12} color={C.muted}>{value.size==='4K'?'Hasta 3840 px':value.size==='1080 px'?'Hasta 1080 px':value.size==='Alta'?t('Hasta 2048 px'):value.size==='Media'?t('Hasta 1280 px'):t('Conservar dimensiones de origen, tras el recorte.')}</Txt></View>{value.format==='JPEG'&&<Control name={t('Calidad')} value={value.quality} onChange={quality=>change({quality})} min={1} max={100} resetValue={defaults.quality} format={v=>v+'%'}/>}</View>;
}
