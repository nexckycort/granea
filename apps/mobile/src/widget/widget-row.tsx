import {useState} from 'react';
import {GalleryThumbnails} from 'lucide-react-native';
import {showDialog} from '../components/ui/dialog';
import {Group,Row} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {widgetModule} from './widget-module';

/** Asks the launcher to add the widget. Hidden where the app cannot ask. */
export function WidgetRow(){
 const t=useTranslation();
 const [available]=useState(()=>widgetModule?.canPin()===true);
 if(!available)return null;
 const add=()=>{
  if(!widgetModule?.pin())showDialog(t('Widget de últimas fotos'),t('Mantén pulsada la pantalla de inicio y añádelo desde los widgets.'));
 };
 return <Group><Row divider={false} icon={GalleryThumbnails} title={t('Añadir el widget de últimas fotos')}
  subtitle={t('Muestra tus 12 fotos más recientes en la pantalla de inicio, a la vista de quien mire tu teléfono.')} onPress={add}/></Group>;
}
