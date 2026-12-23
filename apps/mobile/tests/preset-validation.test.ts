import {newMask} from '../src/masks/mask-model';
import {expect,test} from 'bun:test';
import {freshEdit,line,photoRecipeEdit,scaleRecipe,type Photo,type Recipe} from '../src/editor/model';
import {blank,decodeLibrary,encodeLibrary} from '../src/library/library-codec';
import {parseCube,validateCube} from '../src/presets/cube-lut';
import {decodeRecipe,portableRecipe} from '../src/presets/recipe-file';

const edit=freshEdit();
const photo:Photo={id:'p',uri:'original',preview:'preview',width:400,height:300,name:'p',created:0,favorite:false,edit,history:[]};
const recipe:Recipe={id:'r',name:'test',description:'',edit};
const layer=(id:string)=>({id,type:'gaussian-blur' as const,amount:20,intensity:80,enabled:true});
const read=(value:unknown)=>decodeRecipe(JSON.stringify({name:'x',version:1,format:'granea-preset',edit:value}));

test('a preset keeps the mask of the photo it is applied to',()=>{
 const masks=[{...newMask('m',{kind:'Radial',x:.5,y:.5,radius:.4}),exposure:20}];
 const target={...edit,masks};
 const preset={...recipe,edit:{...edit,exposure:10,masks:[newMask('other',{kind:'Degradado',x:0,y:0,radius:.4})]}};
 for(const item of [preset,decodeRecipe(portableRecipe(preset))]){
  expect(photoRecipeEdit(target,item)).toMatchObject({masks,exposure:10});
  expect(photoRecipeEdit(target,{...item,strength:0})).toBe(target);
 }
});

test('preset strength fades the luminance curve toward no change',()=>{
 const curved={...edit,luminanceCurve:[0,0,0,0,0]};
 for(const strength of [0,50,100])expect(scaleRecipe(curved,strength).luminanceCurve).toEqual(line.map(value=>value*(1-strength/100)));
 expect(scaleRecipe(edit,50).luminanceCurve).toBeUndefined();
});

test('a LUT table that is short by one byte is rejected, and every parsed table is accepted',()=>{
 for(const edge of [2,3,4,33]){
  const lut=parseCube('LUT_3D_SIZE '+edge+'\n'+'0.1 0.2 0.3\n'.repeat(edge**3));
  expect(validateCube(lut)).toEqual(lut);
 }
 const lut={edge:2,data:'A'.repeat(43)+'=',domainMin:[0,0,0],domainMax:[1,1,1]};
 expect(validateCube(lut)).toBeDefined();
 expect(validateCube({...lut,data:'A'.repeat(42)+'=='})).toBeUndefined();
});

test('imported presets cannot exceed the spatial budget or lose layers',()=>{
 const layers=['a','b','c','d','e','f','g'].map(id=>layer(id));
 expect(()=>read({layers})).toThrow('demasiados efectos');
 expect(()=>read({layers:layers.slice(1),eyes:{sharpness:20}})).toThrow('demasiados efectos');
 expect(read({layers:layers.slice(1)}).edit.layers).toHaveLength(6);
 expect(()=>read({layers:[layer('a'),{...layer('b'),type:'missing-effect'}]})).toThrow('no válido');
 expect(read({layers:[]}).edit.layers??[]).toHaveLength(0);
});

test('saved edits over the spatial budget still load untouched',()=>{
 const layers=['a','b','c','d','e','f','g'].map(id=>layer(id));
 const {library,dropped}=decodeLibrary(encodeLibrary({...blank,photos:[{...photo,edit:{...edit,layers}}]}),'file:///docs/');
 expect(dropped).toBe(0);
 expect(library.photos[0].edit.layers).toHaveLength(7);
});
