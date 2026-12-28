import {View} from 'react-native';
import {Bookmark,Camera,ImageIcon,Plus,LayoutGrid} from 'lucide-react-native';
import {Appear} from '../components/ui/appear';
import {dur} from '../components/ui/motion';
import {TabBar} from '../components/ui/ui';
import {C} from '../theme/theme';
import {isLibraryTab,type LibraryTab} from './use-library-browser';

const tabs=[
 {name:'Fotos',icon:ImageIcon},
 {name:'Presets',icon:Bookmark},
 {name:'Importar',icon:Plus,action:'primary' as const},
 {name:'Cámara',icon:Camera},
 {name:'Collages',icon:LayoutGrid},
];

type Props={
 active:LibraryTab;
 onChange:(tab:LibraryTab)=>void;
 add:()=>void;
};

export function LibraryNav({active,onChange,add}:Props){
 // Comes back with a small rise after the selection bar leaves its place.
 return <View style={{backgroundColor:C.bg}}><Appear rise={14} duration={dur.fast}><TabBar active={active} items={tabs} onChange={name=>{
  if(name==='Importar')add();
  else if(isLibraryTab(name))onChange(name);
 }}/></Appear></View>;
}
