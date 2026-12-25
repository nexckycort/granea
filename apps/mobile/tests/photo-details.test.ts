import {expect,test} from 'bun:test';
import {makeNegative} from '../src/camera/analog-camera';
import {addStep,applyPhotoRecipe,builtInRecipes,freshEdit,photoRecipeEdit,type Edit,type Photo,type Recipe} from '../src/editor/model';
import {translators,type Language} from '../src/i18n/copy';
import {fileSizeLabel,formatResolution,photoDetails,presetName} from '../src/library/photo-details';

const {es,en}=translators;
const taken=new Date(2026,2,5,18,30).getTime(),added=new Date(2026,4,1,9,0).getTime();
const photo=(change:Partial<Photo>={}):Photo=>{
 const edit=freshEdit();
 return {id:'p',uri:'file:///p.jpg',preview:'file:///p-preview.jpg',name:'p',width:4032,height:3024,created:added,takenAt:taken,favorite:false,edit,history:[{name:'Original',edit,time:0}],...change};
};
const edited=(change:Partial<Edit>)=>photo({edit:{...freshEdit(),...change}});
const recipe=(name:string,change:Partial<Edit>):Recipe=>({id:name,name,description:'',edit:{...freshEdit(),...change}});
const shown=(value:Photo,recipes:Recipe[]=[],language:Language='es')=>Object.fromEntries(photoDetails(value,recipes,language,translators[language]).map(detail=>[detail.name,detail.value]));

test('resolution carries its megapixels in the style of each language',()=>{
 expect(formatResolution(4032,3024,'es')).toBe('4032 × 3024 px (12,2 MP)');
 expect(formatResolution(4032,3024,'en')).toBe('4032 × 3024 px (12.2 MP)');
 expect(formatResolution(6000,4000,'en')).toBe('6000 × 4000 px (24 MP)');
 expect(formatResolution(5000,2000,'en')).toBe('5000 × 2000 px (10 MP)');
 expect(formatResolution(800,600,'es')).toBe('800 × 600 px (0,48 MP)');
 expect(formatResolution(40,30,'en')).toBe('40 × 30 px (0.01 MP)');
});

test('a plain photo shows its size and when it was taken, and nothing that does not apply',()=>{
 expect(Object.keys(shown(photo()))).toEqual(['Fecha de captura','Resolución original']);
 expect(shown(photo())['Fecha de captura']).toContain('5 de marzo de 2026');
 expect(shown(photo(),[],'en')['Date taken']).toContain('March 5, 2026');
});

test('a photo without a date never passes the day it was added as the day it was taken',()=>{
 for(const takenAt of [null,undefined]){
  const details=shown(photo({takenAt}));
  expect(details['Fecha de captura']).toBeUndefined();
  expect(details['Añadida a Granea']).toContain('1 de mayo de 2026');
 }
});

test('only a crop adds the resulting size',()=>{
 expect(shown(edited({crop:'1:1'}))['Tamaño con el recorte']).toBe('3024 × 3024 px (9,1 MP)');
 expect(shown(edited({crop:'1:1'}))['Resolución original']).toBe('4032 × 3024 px (12,2 MP)');
 expect(shown(edited({crop:'9:16',rotation:90}),[],'en')['Size after cropping']).toBe('2268 × 4032 px (9.1 MP)');
 for(const same of [edited({rotation:90}),edited({crop:'Libre',straighten:4})])expect(shown(same)['Tamaño con el recorte']).toBeUndefined();
});

test('the Granea camera shows with its film',()=>{
 const developed=makeNegative(photo(),{profile:'silver',film:'Sol 100',exposure:0,temperature:0});
 expect(shown(developed)['Cámara de Granea']).toBe('Plata 400 · Sol 100');
 expect(shown(developed,[],'en')['Granea camera']).toContain('Sun 100');
 expect(shown(developed)['Preset usado']).toBeUndefined();
});

test('names the preset from the look, the history or the filter',()=>{
 const warm=recipe('Mi verano',{temperature:20,layers:[{id:'a',type:'grain',amount:10,intensity:100,enabled:true}]});
 // The editor saves a preset from the gallery as a step called Filtros, so only the look tells which one it was.
 const inEditor=addStep(photo(),photoRecipeEdit(freshEdit(),warm),'Filtros');
 expect(presetName(inEditor,[warm],es)).toBe('Mi verano');
 expect(presetName(addStep(inEditor,{...inEditor.edit,crop:'1:1'},'Recortar'),[warm],es)).toBe('Mi verano');

 const classic=applyPhotoRecipe(photo(),builtInRecipes[3]);
 expect(presetName(classic,[],en)).toBe('Classic B&W');
 const adjusted=addStep(classic,{...classic.edit,exposure:9},'Luz');
 expect(presetName(adjusted,[],en)).toBe('Classic B&W');
 expect(presetName(addStep(adjusted,{...freshEdit(),filter:'F100'},'Filtros'),[],es)).toBe('F100');

 expect(presetName(edited({filter:'BW2',exposure:3}),[],es)).toBe('B&W 02');
});

test('a photo without a preset names none',()=>{
 expect(presetName(photo(),[recipe('Vacío',{})],es)).toBeUndefined();
 expect(presetName(edited({exposure:12}),[],es)).toBeUndefined();
 const reset=addStep(applyPhotoRecipe(photo(),builtInRecipes[0]),freshEdit(),'Restablecer');
 expect(presetName(addStep(reset,{...freshEdit(),exposure:4},'Luz'),[],es)).toBeUndefined();
});

test('the file size covers waiting, a missing file and a failed read',()=>{
 expect(fileSizeLabel({kind:'ready',value:4_560_000},'es',es)).toBe('4,6 MB');
 expect(fileSizeLabel({kind:'ready',value:4_560_000},'en',en)).toBe('4.6 MB');
 expect(fileSizeLabel({kind:'loading'},'en',en)).toBe('Calculating…');
 expect(fileSizeLabel({kind:'ready',value:null},'en',en)).toBe('The photo file could not be found.');
 expect(fileSizeLabel({kind:'failed'},'en',en)).toBe('The photo file could not be read.');
});
