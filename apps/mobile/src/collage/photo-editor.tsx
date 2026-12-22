import {useState} from 'react';
import {StyleSheet,View} from 'react-native';
import {Editor} from '../editor/editor';
import {useCatalog} from '../library/catalog-provider';
import type {Photo} from '../editor/model';
import {localPhoto} from './photo-source';
import type {Picture} from './layout';

const unavailable=()=>{};
export function PhotoEditor({picture,cancel,confirm}:{picture:Picture;cancel:()=>void;confirm:(photo:Photo)=>void}){
 const {db,update}=useCatalog();
 const [draft,save]=useState(()=>localPhoto(picture));
 return <View accessibilityViewIsModal style={StyleSheet.absoluteFill}>
  <Editor focused photo={draft} initialPanel="Filtros" onSave={save} onBack={cancel} onExport={confirm}
   recipes={db.recipes} onRecipes={recipes=>update({recipes})}
   onHistory={unavailable} onRecipe={unavailable} onFavorite={unavailable} onCopy={unavailable}
   copied={null} onFace={unavailable} faceFailed={false}/>
 </View>;
}
