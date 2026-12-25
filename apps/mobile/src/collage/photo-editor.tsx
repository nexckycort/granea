import {useState} from 'react';
import {StyleSheet,View} from 'react-native';
import {Editor} from '../editor/editor';
import {useDepthScans} from '../lens/use-depth-scans';
import {useCatalog} from '../library/catalog-provider';
import type {Photo} from '../editor/model';
import {localPhoto} from './photo-source';
import type {Picture} from './layout';

const unavailable=()=>{};
export function PhotoEditor({picture,cancel,confirm}:{picture:Picture;cancel:()=>void;confirm:(photo:Photo)=>void}){
 const {db,update}=useCatalog();
 const [draft,save]=useState(()=>localPhoto(picture));
 // The photo is a copy outside the library, so its depth is measured here and travels with the picture.
 const depths=useDepthScans([draft],(uri,depth)=>save(photo=>photo.uri===uri?{...photo,depth}:photo));
 return <View accessibilityViewIsModal style={StyleSheet.absoluteFill}>
  <Editor focused photo={draft} initialPanel="Filtros" onSave={next=>save(photo=>({...next,depth:photo.depth}))} onBack={cancel} onExport={confirm}
   recipes={db.recipes} onRecipes={recipes=>update({recipes})}
   onHistory={unavailable} onRecipe={unavailable} onFavorite={unavailable} onCopy={unavailable}
   copied={null} onFace={unavailable} faceFailed={false} depths={depths}/>
 </View>;
}
