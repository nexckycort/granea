import {useFlag} from '@nexckycort/nexo/react';
import {refreshStaleFlags} from '../diagnostics/nexo';
import {recapBannerFlag,recapBannerDefault} from './recap-banner';
import {photoKey,usePhotoCells} from './photo-cells';
import {RollHeader} from './roll-header';
import {coverFrame} from './roll-order';
import {useCallback,useEffect,useLayoutEffect,useMemo,useRef} from 'react';
import Animated,{useAnimatedStyle,useSharedValue,withDelay,withTiming} from 'react-native-reanimated';
import {AppState,FlatList,StyleSheet,useWindowDimensions} from 'react-native';
import {useLatest} from '../lib/use-latest';
import {C} from '../theme/theme';
import {dur} from '../components/ui/motion';
import {SelectionBar} from './selection-bar';
import type {Origin} from '../editor/flight';
import type {Photo} from '../editor/model';
import type {Panel} from '../editor/editor-categories';
import type {LibraryBrowser} from './use-library-browser';

type Props={
 actions:()=>void;
 /** Whether the roll is in front. Behind another view it stays mounted, without being drawn. */
 shown:boolean;
 photos:Photo[];browser:LibraryBrowser;open:(id:string,panel?:Panel,from?:Origin)=>void;
 settings:()=>void;add:()=>void;
};

export function Roll({shown,actions,photos,browser,open:openPhoto,settings,add}:Props){
 const {width,height}=useWindowDimensions();
 const h=Math.min(530,Math.round(height*.49));
 const w=(width-24)/3;
 // The library replaces the list on every edit or import, so the cover follows them and nothing else.
 const lead=useMemo(()=>coverFrame(photos),[photos]);
 const selecting=shown&&browser.selection;
 const banner=useFlag(recapBannerFlag,recapBannerDefault);
 useEffect(()=>{
  const listener=AppState.addEventListener('change',state=>{
   if(state==='active')refreshStaleFlags();
  });
  return ()=>listener.remove();
 },[]);
 const list=useRef<FlatList<Photo>>(null);
 // New photos go to the top, so the roll returns there to show them.
 const newest=photos[0]?.id,amount=useRef(photos.length);
 useLayoutEffect(()=>{
  const added=photos.length>amount.current;
  amount.current=photos.length;
  if(added)list.current?.scrollToOffset({offset:0,animated:false});
 },[newest,photos.length]);
 const drawn=useSharedValue(shown?1:0);
 useLayoutEffect(()=>{drawn.set(shown?1:withDelay(dur.base,withTiming(0,{duration:0})));},[shown,drawn]);
 const visible=useAnimatedStyle(()=>({opacity:drawn.get()}));
 // The styles panel opens by itself only on a photo without edits.
 const open=(photo:Photo,from?:Origin)=>openPhoto(photo.id,photo.history.length>1?undefined:'Filtros',from);
 const {selectionToggle,setSelected,setSection,startSelection}=browser;
 const latest=useLatest({photos,lead,selecting,open,add,settings});
 const resume=useCallback(()=>{const now=latest.current;if(now.lead)now.open(now.lead);else now.add();},[latest]);
 const selectAll=useCallback(()=>setSelected(latest.current.photos.map(p=>p.id)),[latest,setSelected]);
 const openSettings=useCallback(()=>latest.current.settings(),[latest]);
 // The same element while nothing in it changes, so marking a photo does not draw the cover again.
 const header=useMemo(()=><RollHeader lead={lead} width={width} height={h} selecting={selecting} banner={banner}
  resume={resume} startSelection={startSelection} selectAll={selectAll} settings={openSettings} setSection={setSection}/>,
  [lead,width,h,selecting,banner,resume,startSelection,selectAll,openSettings,setSection]);
 const cell=usePhotoCells({width:w,selecting,marked:selecting?browser.selectedIds:unmarked,
  press:(photo,from)=>selecting?selectionToggle(photo.id):open(photo,from),select:photo=>selectionToggle(photo.id)});
 function edit(photo:Photo){browser.finishSelection();open(photo);}
 return <Animated.View style={[styles.roll,visible]} pointerEvents={shown?'auto':'none'}
  importantForAccessibility={shown?'auto':'no-hide-descendants'} accessibilityElementsHidden={!shown}>
  <FlatList ref={list} data={photos} keyExtractor={photoKey} numColumns={3} ListHeaderComponent={header}
   columnWrapperStyle={styles.columns} initialNumToRender={9} maxToRenderPerBatch={6} windowSize={5} renderItem={cell}/>
  {selecting&&<SelectionBar count={browser.selected.length} cancel={browser.finishSelection} actions={actions}
   edit={()=>{const photo=photos.find(p=>browser.selectedIds.has(p.id));if(photo)edit(photo);}}/>}
 </Animated.View>;
}
const unmarked:ReadonlySet<string>=new Set();
const styles=StyleSheet.create({
 roll:{flex:1,backgroundColor:C.paper},
 columns:{paddingHorizontal:8,gap:4},
});
