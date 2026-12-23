import {FolderOpen,Heart,ImageIcon,Images} from 'lucide-react-native';
import {EmptyState} from '../components/ui/empty-state';
import {Button} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';

const content={
 library:{icon:Images,title:'Tu biblioteca está vacía',text:'Importa fotos para empezar a editar y organizarlas.'},
 favorites:{icon:Heart,title:'Aún no tienes favoritas',text:'Mantén pulsada una foto y elige “Añadir a favoritas” en Acciones.'},
 album:{icon:FolderOpen,title:'Este álbum está vacío',text:'Mantén pulsada una foto y elige “Mover a álbum” en Acciones.'},
};

/** Says how to fill this particular place. Only an empty library asks for an import. */
export function EmptyPhotos({kind,add}:{kind:keyof typeof content;add:()=>void}){
 const t=useTranslation();
 const {icon,title,text}=content[kind];
 return <EmptyState paper icon={icon} title={t(title)} text={t(text)}>
  {kind==='library'?<Button secondary onPress={add} icon={ImageIcon}>{t('Importar fotos')}</Button>:null}
 </EmptyState>;
}
