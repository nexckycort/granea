import {UpdateGroup} from './update-group';
import {FilmCredits} from '../film/film-credits';
import Constants from 'expo-constants';
import { useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { showDialog } from '../components/ui/dialog';
import { Archive, Check, Code2, Download, History, Info, Palette, SettingsIcon, Star, Trash2 } from 'lucide-react-native';
import { C } from '../theme/theme';
import { type Settings } from '../editor/model';
import { clearPreservedData, hasPreservedData, saveLanguageChoice } from '../library/storage';
import { Brand, Group, Header, Row, Segments, ToggleRow, Txt, s } from '../components/ui/ui';
import { ExportConfig } from './export-config';
import { GalleryAlbum } from './gallery-album';
import { HelpGroup } from '../diagnostics/help-group';
import { openStorePage } from '../review/review';
import { type LanguageChoice } from '../i18n/language-choice';
import { useLanguageChoice, useTranslation } from '../i18n/language-provider';
import { WidgetRow } from '../widget/widget-row';

const version='v'+(Constants.expoConfig?.version??'');

/** Each language is written in itself, so it can be found by someone who cannot read the current one. */
const languages = { Sistema: 'system', Español: 'es', English: 'en' } as const satisfies Record<string, LanguageChoice>;
type LanguageLabel = keyof typeof languages;
const languageLabels: readonly LanguageLabel[] = ['Sistema', 'Español', 'English'];

function LanguagePicker() {
 const t = useTranslation();
 const choice = useLanguageChoice();
 const value = languageLabels.find(label => languages[label] === choice) ?? 'Sistema';
 return <><Txt weight="600">{t('Idioma')}</Txt><Segments items={languageLabels} value={value} onChange={label => { saveLanguageChoice(languages[label]).catch(() => {}); }}/></>;
}

export type SettingsRoute = 'settings' | 'preferences' | 'color' | 'exportSettings' | 'about' | 'license';

export function SettingsScreen(props: {
  screen: SettingsRoute;
  settings: Settings;
  setPref: (value: Partial<Settings>) => void;
  goBack: () => void;
  setScreen: (screen: SettingsRoute) => void;
  /** Missing while no photo has been opened, because the history belongs to one. */
  openHistory?: () => void;
  openBackup: () => void;
}) {
 const t = useTranslation();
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
  {screen==='settings'&&<><Group><Row title={t('Preferencias')} chevron icon={SettingsIcon} onPress={()=>setScreen('preferences')}/><Row title={t('Gestión del color')} chevron icon={Palette} onPress={()=>setScreen('color')}/><Row title={t('Exportación')} chevron icon={Download} onPress={()=>setScreen('exportSettings')}/><Row title={t('Copia de seguridad')} chevron icon={Archive} onPress={openBackup}/>{openHistory&&<Row title={t('Historial de edición')} chevron icon={History} onPress={openHistory}/>}<Row title={t('Acerca de Granea')} chevron icon={Info} onPress={()=>setScreen('about')}/><Row title={t('Código abierto')} chevron icon={Code2} onPress={()=>setScreen('license')} divider={false}/></Group><UpdateGroup/><HelpGroup/><View style={{marginTop:30}}><Brand size={27}/><Txt size={12} color={C.muted}>{version} · {t('De evuo.')}</Txt></View></>}
  {screen==='preferences'&&<><LanguagePicker/><Txt weight="600">{t('Ajustes generales')}</Txt><Group><ToggleRow title={t('Mostrar información de la foto')} value={settings.info} onChange={info=>setPref({info})}/><ToggleRow divider={false} title={t('Respuesta háptica')} value={settings.haptics} onChange={haptics=>setPref({haptics})}/></Group><WidgetRow/><Txt size={12} color={C.muted}>{t('Las fotos y los presets se guardan en este dispositivo.')}</Txt>{preserved&&<Group><Row title={t('Eliminar copias de recuperación')} subtitle={t('Granea guardó una copia de datos que no pudo leer y pausó la limpieza de archivos.')} icon={Trash2} danger onPress={confirmClear}/></Group>}</>}
  {screen==='color'&&<><Txt weight="600">{t('Perfil de color')}</Txt><Group><Row title={t('sRGB (recomendado)')} right={<Check size={18} color={C.sand}/>}/></Group><Txt size={13} color={C.muted}>{t('El motor de esta versión trabaja en sRGB con exportación de 8 bits. Display P3, Adobe RGB y 16 bits aún no están disponibles.')}</Txt><Txt weight="600">{t('Profundidad de color')}</Txt><Group><Row title={t('8 bits por canal')} right={<Check size={18} color={C.sand}/>}/></Group></>}
  {screen==='exportSettings'&&<><ExportConfig value={settings} change={setPref}/><GalleryAlbum/></>}
  {screen==='about'&&<><View style={{alignItems:'center',gap:12,padding:24}}><Brand size={54}/><Txt>{version}</Txt><Txt color={C.muted} style={{textAlign:'center'}}>{t('Editor de fotos libre y de código abierto. Sin suscripción, sin anuncios y sin marca de agua.')}</Txt></View><Group><Row title={t('Valorar Granea')} subtitle={t('Abre la página de Granea en la tienda.')} chevron icon={Star} onPress={()=>{openStorePage().catch(()=>showDialog(t('Valorar Granea'),t('No se pudo abrir la tienda.')));}}/><Row title={t('Licencia')} chevron icon={Code2} right={<Txt color={C.muted}>MIT</Txt>} onPress={()=>setScreen('license')}/><Row title={t('Privacidad')} chevron icon={Info} onPress={()=>showDialog(
    t('Privacidad'),
    t('Granea no tiene cuentas ni anuncios. Tus fotos se guardan en este dispositivo y no se envían. Si algo falla, se envía un informe técnico que puedes desactivar en Configuración.'),
    [
      {text:t('Cerrar'),style:'cancel'},
      {text:t('Política de privacidad'),onPress:()=>{void Linking.openURL('https://github.com/nexckycort/granea/blob/main/apps/mobile/store/privacy.md');}},
    ],
  )}/></Group></>}
  {screen==='license'&&<><Brand size={33}/><Txt weight="600">{t('Licencia MIT')}</Txt><Txt color={C.muted}>{t('El código fuente de Granea se entrega bajo la licencia MIT. Conserva el aviso de copyright y la licencia cuando redistribuyas el software. Las dependencias conservan sus propias licencias.')}</Txt><Group><Row title="Expo + React Native"/><Row title="React Native Skia"/><Row title="Lucide Icons"/><Row title="React Native SVG"/></Group><FilmCredits/></>}
  </ScrollView></View>;
 }
