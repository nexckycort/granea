import {Bookmark,Camera,ImageIcon,Plus,SlidersHorizontal} from 'lucide-react-native';
import {TabBar} from '../components/ui/ui';
import {isLibraryTab,type LibraryTab} from './use-library-browser';

const tabs=[
 {name:'Fotos',icon:ImageIcon},
 {name:'Presets',icon:Bookmark},
 {name:'Importar',icon:Plus,action:'primary' as const},
 {name:'Cámara',icon:Camera,action:'secondary' as const},
 {name:'Herramientas',icon:SlidersHorizontal},
];

type Props={
 active:LibraryTab;
 onChange:(tab:LibraryTab)=>void;
 camera:()=>void;
 add:()=>void;
};

export function LibraryNav({active,onChange,camera,add}:Props){
 return <TabBar active={active} items={tabs} onChange={name=>{
  if(name==='Importar')add();
  else if(name==='Cámara')camera();
  else if(isLibraryTab(name))onChange(name);
 }}/>;
}
