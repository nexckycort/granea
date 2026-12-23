import {FolderOpen,Heart,ImageIcon,Images} from 'lucide-react-native';
import {View} from 'react-native';
import {Appear} from '../components/ui/appear';
import {Button,Title,Txt} from '../components/ui/ui';
import {useTranslation} from '../i18n/language-provider';
import {C} from '../theme/theme';

const content={
 library:{icon:Images,title:'Tu biblioteca está vacía',text:'Importa fotos para empezar a editar y organizarlas.'},
 favorites:{icon:Heart,title:'Aún no tienes favoritas',text:'Mantén pulsada una foto y elige “Añadir a favoritas” en Acciones.'},
 album:{icon:FolderOpen,title:'Este álbum está vacío',text:'Mantén pulsada una foto y elige “Mover a álbum” en Acciones.'},
};

/** Says how to fill this particular place. Only an empty library asks for an import. */
export function EmptyPhotos({kind,add}:{kind:keyof typeof content;add:()=>void}){
 const t=useTranslation();
 const {icon:Icon,title,text}=content[kind];
 return <Appear rise={10} style={{flex:1,alignItems:'center',justifyContent:'center',paddingHorizontal:36,gap:12}}>
  <Icon color={C.faint} size={52} strokeWidth={1.2}/>
  <Title size={32} color={C.black}>{t(title)}</Title>
  <Txt color={C.olive} style={{textAlign:'center',lineHeight:22}}>{t(text)}</Txt>
  {kind==='library'&&<View style={{alignSelf:'stretch',paddingTop:6}}><Button secondary onPress={add} icon={ImageIcon}>{t('Importar fotos')}</Button></View>}
 </Appear>;
}
