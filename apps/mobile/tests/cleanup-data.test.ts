import {expect,test} from 'bun:test';
import {decodeCleanup,setCleanup} from '../src/editor/cleanup';
import {decodeEdit} from '../src/editor/edit-codec';
import {addStep,applyPhotoRecipe,freshEdit,pastedEdit,scaleRecipe,type Edit,type Photo,type Recipe} from '../src/editor/model';
import {pasteSelected} from '../src/editor/selective-paste';
import {fitsSpatialBudget,type EffectLayer} from '../src/layers/layers';
import {blank,decodeLibrary,encodeLibrary} from '../src/library/library-codec';
import {redevelop,startingLook} from '../src/camera/redevelop';
import {parseLightroomPreset} from '../src/presets/lightroom-file';
import {lightroomRecipe} from '../src/presets/lightroom-preset';
import {decodePresetQr,encodePresetQr} from '../src/presets/preset-qr';
import {decodeRecipe,portableRecipe} from '../src/presets/recipe-file';

const cleanup={dehaze:35,noise:60};
const edit:Edit={...freshEdit(),exposure:10,cleanup};
const photoWith=(value:Edit):Photo=>({id:'a',name:'a',uri:'file:///docs/granea-photos/a.jpg',preview:'file:///docs/granea-photos/a-p.jpg',width:40,height:30,created:1,favorite:false,
 edit:value,history:[{name:'Original',edit:freshEdit(),time:1},{name:'Detalles',edit:value,time:2}]});
const recipe:Recipe={id:'r',name:'Claro',description:'',edit,strength:100};
const blurs=(count:number):EffectLayer[]=>Array.from({length:count},(_,i)=>({id:String(i),type:'gaussian-blur',amount:30,intensity:100,enabled:true}));

test('edits without cleanup decode unchanged, and bad values are bounded or dropped',()=>{
 expect(decodeEdit(freshEdit())).toEqual(freshEdit());
 expect('cleanup' in decodeEdit(freshEdit())!).toBe(false);
 expect(decodeEdit({...freshEdit(),cleanup})!.cleanup).toEqual(cleanup);
 expect(decodeCleanup({dehaze:-900,noise:900})).toEqual({dehaze:-100,noise:100});
 expect(decodeCleanup({dehaze:'x',noise:-5})).toBeUndefined();
 expect(decodeCleanup([1])).toBeUndefined();
 expect(setCleanup(cleanup,{dehaze:0})).toEqual({dehaze:0,noise:60});
 expect(setCleanup({dehaze:0,noise:60},{noise:0})).toBeUndefined();
});

test('the library keeps cleanup in edits, history and presets, and counts a damaged one',()=>{
 const library={...blank,onboarded:true,photos:[photoWith(edit)],recipes:[recipe]};
 const saved=decodeLibrary(encodeLibrary(library),'file:///docs/');
 expect(saved.dropped).toBe(0);
 expect(saved.library.photos[0]!.edit.cleanup).toEqual(cleanup);
 expect(saved.library.photos[0]!.history[1]!.edit.cleanup).toEqual(cleanup);
 expect(saved.library.recipes[0]!.edit.cleanup).toEqual(cleanup);
 const damaged=JSON.parse(encodeLibrary({...library,recipes:[]})) as {photos:{edit:{cleanup:unknown}}[]};
 damaged.photos[0]!.edit.cleanup='broken';
 expect(decodeLibrary(JSON.stringify(damaged),'file:///docs/').dropped).toBe(1);
});

test('copying, selective paste, presets and history carry cleanup',()=>{
 const target=photoWith({...freshEdit(),contrast:20});
 expect(pastedEdit(target.edit,edit).cleanup).toEqual(cleanup);
 const pasted=pasteSelected(target,edit,['Detalle y textura']).edit;
 expect(pasted.cleanup).toEqual(cleanup);
 expect(pasted.contrast).toBe(20);
 expect(pasteSelected(target,edit,['Luz']).edit.cleanup).toBeUndefined();
 expect(pasteSelected(photoWith(edit),freshEdit(),['Detalle y textura']).edit.cleanup).toBeUndefined();
 expect(applyPhotoRecipe(target,{...recipe,strength:50}).edit.cleanup).toEqual({dehaze:17.5,noise:30});
 expect(scaleRecipe(edit,0).cleanup).toBeUndefined();
 expect(addStep(photoWith(edit),{...edit,cleanup:{...cleanup}},'x').history).toHaveLength(2);
 // Another film changes the look, not the corrections of the photo.
 expect(redevelop(edit,startingLook(target),'silver','Original',100).cleanup).toEqual(cleanup);
});

test('preset files and QR codes carry cleanup and bound what they read',()=>{
 expect(decodeRecipe(portableRecipe(recipe)).edit.cleanup).toEqual(cleanup);
 expect(decodePresetQr(encodePresetQr(recipe,'')).edit.cleanup).toEqual(cleanup);
 expect(encodePresetQr({...recipe,edit:{...edit,cleanup:undefined}},'')).not.toContain('cleanup');
 const wild=JSON.parse(portableRecipe(recipe)) as {edit:{cleanup:unknown}};
 wild.edit.cleanup={dehaze:1e9,noise:-1};
 expect(decodeRecipe(JSON.stringify(wild)).edit.cleanup).toEqual({dehaze:100,noise:0});
});

test('noise reduction counts toward the spatial budget',()=>{
 expect(fitsSpatialBudget(blurs(6))).toBe(true);
 expect(fitsSpatialBudget(blurs(6),0,50)).toBe(false);
 expect(fitsSpatialBudget(blurs(4),0,50)).toBe(true);
 const heavy={...recipe,edit:{...edit,layers:blurs(6)}};
 expect(()=>decodeRecipe(portableRecipe(heavy))).toThrow('demasiados efectos');
});

test('Lightroom dehaze and noise reduction stay in the imported develop settings, without counting twice',()=>{
 const source=`<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
 <rdf:Description xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/" crs:PresetType="Normal" crs:Dehaze="+40" crs:LuminanceSmoothing="55" crs:ColorNoiseReduction="70"/></rdf:RDF></x:xmpmeta>`;
 const {recipe:imported,report}=lightroomRecipe(parseLightroomPreset(source),'Haze');
 expect(imported.edit.develop).toMatchObject({dehaze:40,noise:{luminance:55,color:60}});
 expect(imported.edit.cleanup).toBeUndefined();
 expect(report).toEqual({approximated:[],unsupported:[]});
});
