import {useEffect,useRef,useState} from 'react';
import {GalleryThumbnails} from 'lucide-react-native';
import {showDialog} from '../components/ui/dialog';
import {showToast} from '../components/ui/toast';
import {Group,Row} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {pinWidget} from './pin-widget';
import {widgetModule} from './widget-module';

/** Asks the launcher to add the widget. Hidden where the app cannot ask. */
export function WidgetRow(){
 const t=useTranslation();
 const [available]=useState(()=>widgetModule?.canPin()===true);
 const stopWaiting=useRef<(()=>void)|undefined>(undefined);
 useEffect(()=>()=>stopWaiting.current?.(),[]);
 if(!available||!widgetModule)return null;
 const module=widgetModule;
 const add=()=>{
  stopWaiting.current?.();
  stopWaiting.current=pinWidget(module,()=>showToast(t('Widget añadido a la pantalla de inicio')));
  if(!stopWaiting.current)showDialog(t('Widget de últimas fotos'),t('Mantén pulsada la pantalla de inicio y añádelo desde los widgets.'));
 };
 return <Group><Row divider={false} icon={GalleryThumbnails} title={t('Añadir el widget de últimas fotos')}
  subtitle={t('Muestra tus 12 fotos más recientes en la pantalla de inicio, a la vista de quien mire tu teléfono.')} onPress={add}/></Group>;
}
