import {mock} from 'bun:test';
import assert from 'node:assert/strict';

const key='granea.language';
const stored=new Map();
let failing=false;
const guard=()=>{if(failing)throw new Error('disk');};
mock.module('@react-native-async-storage/async-storage',()=>({default:{
 multiGet:async names=>{guard();return names.map(name=>[name,stored.get(name)??null]);},
 getItem:async name=>{guard();return stored.get(name)??null;},
 setItem:async(name,value)=>{guard();stored.set(name,value);},
}}));
mock.module('expo-file-system',()=>({File:class{},Directory:class{create(){} list(){return [];}},Paths:{document:{uri:'file:///docs/'}}}));
mock.module('expo-image-manipulator',()=>({ImageManipulator:{},SaveFormat:{}}));
mock.module('expo-constants',()=>({default:{expoConfig:{version:'1'}}}));
mock.module('expo-localization',()=>({useLocales:()=>[{languageCode:'es'}]}));
mock.module('react-native',()=>({
 Image:{},ScrollView:'ScrollView',View:'View',
 Linking:{openSettings:()=>assert.fail('The language sent the user to the system settings')},
}));
mock.module('lucide-react-native',()=>Object.fromEntries(['Archive','Check','Code2','Download','History','Info','Palette','SettingsIcon','Star','Trash2'].map(name=>[name,name])));
mock.module('../../src/lib/images',()=>({images:{}}));
mock.module('../../src/lib/asset-file',()=>({assetFile:()=>assert.fail('unused')}));
mock.module('../../src/raw/raw-files',()=>({removeUnusedNegatives:()=>assert.fail('unused')}));
mock.module('../../src/components/ui/dialog',()=>({showDialog:()=>{}}));
mock.module('../../src/components/ui/ui',()=>({...Object.fromEntries(['Brand','Group','Header','Row','Segments','ToggleRow','Txt'].map(name=>[name,name])),s:{}}));
mock.module('../../src/settings/export-config',()=>({ExportConfig:'ExportConfig'}));
mock.module('../../src/settings/gallery-album',()=>({GalleryAlbum:'GalleryAlbum'}));
mock.module('../../src/diagnostics/help-group',()=>({HelpGroup:'HelpGroup'}));
mock.module('../../src/review/review',()=>({openStorePage:()=>{}}));
mock.module('../../src/widget/widget-row',()=>({WidgetRow:'WidgetRow'}));

// Enough of React to call the provider and the screen as functions.
let context;
const effects=[];
const element=(type,props)=>({type,props});
const runtime={jsx:element,jsxs:element,jsxDEV:element,Fragment:'Fragment'};
mock.module('react/jsx-runtime',()=>runtime);
mock.module('react/jsx-dev-runtime',()=>runtime);
mock.module('react',()=>({
 createContext:()=>'LanguageContext',use:()=>context,useEffect:run=>effects.push(run),
 useState:initial=>[typeof initial==='function'?initial():initial,()=>{}],
 useSyncExternalStore:(_,get)=>get(),
}));

const {LanguageProvider}=await import('../../src/i18n/language-provider.tsx');
const {languageChoice}=await import('../../src/i18n/language-choice.ts');
const {SettingsScreen}=await import('../../src/settings/settings-screen.tsx');
const {applyPreferences,loadLanguageChoice,readPreferences}=await import('../../src/library/storage.ts');
const settle=()=>new Promise(resolve=>setTimeout(resolve,5));

function* nodes(tree){
 if(Array.isArray(tree)){for(const child of tree)yield* nodes(child);return;}
 if(!tree||typeof tree!=='object')return;
 if(typeof tree.type==='function'){yield* nodes(tree.type(tree.props));return;}
 yield tree;
 yield* nodes(tree.props?.children);
}
/** Draws Preferences in the language the provider gives. */
function preferences(){
 const provided=LanguageProvider({children:null});
 assert.ok(provided,'The app is still waiting for the language');
 context=provided.props.value;
 const drawn=[...nodes(SettingsScreen({screen:'preferences',settings:{info:true,haptics:true},setPref(){},goBack(){},setScreen(){},openBackup(){}}))];
 return {title:drawn.find(node=>node.type==='Header').props.title,picker:drawn.find(node=>node.type==='Segments').props};
}

// Nothing is drawn before the saved language is known.
assert.equal(LanguageProvider({children:null}),null);
effects.forEach(run=>run());
await settle();
assert.equal(preferences().title,'Preferencias');
assert.equal(preferences().picker.value,'Sistema');

preferences().picker.onChange('English');
assert.equal(preferences().title,'Preferences');
assert.equal(preferences().picker.value,'English');
await settle();

// A new launch reads the choice again.
languageChoice.set('system');
await loadLanguageChoice();
assert.equal(preferences().title,'Preferences');

// Merging a backup keeps the language of this device, and replacing takes the one of the backup.
const backup=await readPreferences();
assert.equal(JSON.parse(backup).language,'en');
preferences().picker.onChange('Español');
await settle();
await applyPreferences(backup,false);
assert.equal(preferences().title,'Preferencias');
await applyPreferences(backup,true);
assert.equal(preferences().title,'Preferences');
stored.delete(key);
languageChoice.set('system');
await applyPreferences(backup,false);
assert.equal(preferences().title,'Preferences');

stored.set(key,'klingon');
await loadLanguageChoice();
assert.equal(preferences().picker.value,'Sistema');

// A full or broken storage never blocks the app or the change.
failing=true;
await loadLanguageChoice();
preferences().picker.onChange('English');
await settle();
assert.equal(preferences().title,'Preferences');
