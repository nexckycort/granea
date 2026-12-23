import {View} from 'react-native';
import {Bookmark,Camera,ImageIcon,Plus,SlidersHorizontal} from 'lucide-react-native';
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
 {name:'Herramientas',icon:SlidersHorizontal},
];

type Props={
 active:LibraryTab;
 onChange:(tab:LibraryTab)=>void;
 /** While the camera stores photos, leaving it would interrupt them. */
 locked:boolean;
 add:()=>void;
};

export function LibraryNav({active,onChange,locked,add}:Props){
 // Comes back with a small rise after the selection bar leaves its place.
 return <View pointerEvents={locked?'none':'auto'} style={{backgroundColor:C.bg,opacity:locked?.4:1}}><Appear rise={14} duration={dur.fast}><TabBar active={active} items={tabs} onChange={name=>{
  if(name==='Importar')add();
  else if(isLibraryTab(name))onChange(name);
 }}/></Appear></View>;
}
