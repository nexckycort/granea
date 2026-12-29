// Isolate native mocks from other Bun suites. Render the real wheel and press its cameras.
import {mock} from 'bun:test';
import assert from 'node:assert/strict';
import {beginRender,useRef,useState} from './hook-state.mjs';
mock.module('expo-linear-gradient',()=>({LinearGradient:'gradient'}));
mock.module('react',()=>({useState,useRef,useEffect:run=>run(),useMemo:run=>run(),memo:type=>type}));
mock.module('react-native',()=>({ScrollView:'scroll',FlatList:'list',StyleSheet:{create:x=>x},Text:'text',TextInput:'input',View:'view'}));
mock.module('lucide-react-native',()=>({Timer:'timer',Palette:'palette',Copy:'copy',Ellipsis:'ellipsis',SunMedium:'sun',LayoutDashboard:'dashboard',Search:'search',Check:'check',Heart:'heart'}));
mock.module('../../src/lib/use-resource',()=>({useResource:()=>({kind:'loading'})}));
mock.module('../../src/lib/asset-file',()=>({assetFile(){}}));
mock.module('../../src/lib/images',()=>({images:{}}));
mock.module('../../src/render/engine',()=>({PhotoRender:'render'}));
mock.module('../../src/components/ui/ui',()=>({Header:'header',Title:'title',Segments:'segments',Txt:'txt',s:{}}));
mock.module('../../src/components/ui/press',()=>({Press:'press'}));
mock.module('../../src/components/ui/favorite-badge',()=>({FavoriteBadge:'badge'}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>x=>x}));
mock.module('../../src/components/ui/dialog',()=>({Modal:'sheet'}));
mock.module('react-native-safe-area-context',()=>({SafeAreaView:'safe'}));
const felt=[];
mock.module('../../src/components/ui/haptics',()=>({haptic:kind=>felt.push(kind)}));
const {CameraWheel}=await import('../../src/camera/camera-wheel.tsx');
const {cameras}=await import('../../src/camera/analog-camera.ts');

const [first,second]=cameras;
let favorites=[],chosen=[];
const toggleFavorite=id=>{favorites=favorites.includes(id)?favorites.filter(item=>item!==id):[...favorites,id];};
function all(item,match,found=[]){
 if(Array.isArray(item))item.forEach(child=>all(child,match,found));
 else if(item?.props){if(match(item))found.push(item);all(item.props.children,match,found);}
 return found;
}
function render(){
 beginRender();
 return CameraWheel({items:cameras,favorites,toggleFavorite,select:item=>chosen.push(item.id),look:{profile:first.id,seed:1,exposure:0,temperature:0}});
}
const button=label=>all(render(),item=>item.props.accessibilityLabel===label)[0].props;
all(render(),item=>item.props.onLayout)[0].props.onLayout({nativeEvent:{layout:{width:400}}});
const wheel=()=>{
 const list=all(render(),item=>item.type==='list'&&item.props.horizontal)[0].props;
 const {paddingLeft,paddingRight}=list.contentContainerStyle;
 assert.equal(56+paddingLeft+list.snapToInterval/2,(400+56)/2);
 assert.equal(paddingLeft+paddingRight+list.snapToInterval,400);
 return index=>list.renderItem({item:cameras[index],index});
};
const sheet=()=>all(render(),item=>item.type==='list'&&item.props.numColumns)[0].props;
const badges=item=>all(item,child=>child.type==='badge').length;

// Holding marks the camera under the finger, not the selected one, and does not select it.
assert.equal(badges(wheel()(1)),0);
wheel()(1).props.onLongPress();
assert.deepEqual(favorites,[second.id]);
assert.deepEqual(felt,['hold']);
assert.deepEqual(chosen,[]);
assert.equal(badges(wheel()(1)),1);
assert.equal(badges(wheel()(0)),0);
assert.equal(wheel()(1).props.accessibilityLabel,second.name+', Favoritas');
assert.equal(wheel()(1).props.accessibilityHint,'Quitar de favoritas');

// The button keeps marking the selected camera.
const catalog=button('Explorar cámaras');
assert.equal(all(catalog.children,node=>node.type==='dashboard').length,1);
assert.equal(all(catalog.children,node=>node.type==='search').length,0);
for(const index of [0,1]){
 const photo=all(wheel()(index),node=>node.props.style?.[0]?.overflow==='hidden')[0];
 const {width,height,borderRadius}=Object.assign({},...photo.props.style);
 assert.equal(width,height);
 assert.ok(borderRadius>0&&borderRadius<width/2);
}
catalog.onPress();
assert.equal(all(render(),node=>node.type==='search').length,1);
const firstCard=sheet().renderItem({item:sheet().data[0]});
all(firstCard,item=>item.props.accessibilityLabel==='Añadir a favoritas · '+first.name)[0].props.onPress();
assert.deepEqual(favorites,[second.id,first.id]);
wheel()(1).props.onLongPress();
assert.deepEqual(favorites,[first.id]);
assert.equal(badges(wheel()(1)),0);

// The list of all cameras answers to the same gesture and stays open.
button('Explorar cámaras').onPress();
const card=()=>{const {data,renderItem}=sheet();return renderItem({item:data[1]});};
all(card(),item=>item.props.onLongPress)[0].props.onLongPress();
assert.deepEqual(favorites,[first.id,second.id]);
assert.equal(all(card(),item=>item.type==='heart')[0].props.fill,'white');
assert.equal(all(render(),item=>item.type==='sheet')[0].props.visible,true);

for(const name of ['Brisa','Palma','Muelle','Sol']){
 const index=cameras.findIndex(camera=>camera.name===name);
 const tile=wheel()(index);
 assert.equal(tile.props.accessibilityLabel,name);
 tile.props.onPress();
 assert.equal(chosen.at(-1),cameras[index].id);
}

assert.equal(sheet().numColumns,3);
const tab=name=>all(render(),item=>item.props.accessibilityRole==='tab'&&all(item,child=>child.props.children===name).length)[0].props;
tab('Favoritos').onPress();
assert.deepEqual(sheet().data.map(row=>row.item.id),[first.id,second.id]);
tab('Todos').onPress();
all(render(),item=>item.type==='input')[0].props.onChangeText('Brisa');
assert.deepEqual(sheet().data.map(row=>row.item.name),['Brisa']);

const {QuickSettings}=await import('../../src/camera/quick-settings.tsx');
const actions=[];
const panel=QuickSettings({format:'9:16',timer:3,close:()=>actions.push('close'),choose:key=>actions.push(key)});
for(const action of all(panel,node=>node.type==='press'))action.props.onPress();
assert.deepEqual(actions,['close','Temporizador','Formato','Tonos de color','Exposición','Disparo','Opciones avanzadas']);

const {nextFormat,orientedFormat}=await import('../../src/camera/capture-format.ts');
let chosenFormat='9:16';
for(const landscape of [false,true]){
 for(const expected of landscape?['16:9','4:3','5:4','1:1']:['9:16','3:4','4:5','1:1']){
  const quick=QuickSettings({format:orientedFormat(chosenFormat,landscape),timer:0,count:1,
   close:()=>assert.fail('format closed the panel'),choose:key=>{
    assert.equal(key,'Formato');
    chosenFormat=nextFormat(chosenFormat);
   }});
  const cell=all(quick,n=>n.props.accessibilityLabel==='Formato')[0];
  assert.equal(cell.props.accessibilityValue.text,expected);
  const labels=all(cell,n=>n.type==='txt');
  assert.deepEqual(labels.map(n=>n.props.children),[expected,'Formato']);
  assert.ok(labels.every(n=>n.props.color==='#FFDA48'));
  cell.props.onPress();
 }
 assert.equal(chosenFormat,'9:16');
}
