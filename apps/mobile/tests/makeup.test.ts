import assert from 'node:assert/strict';
import {test} from 'bun:test';
import {decodeEdit} from '../src/editor/edit-codec.ts';
import {decodeFace,joinRing,pickFace,type Face} from '../src/makeup/face.ts';
import {applyMakeupLook,makeupActive,makeupLooks,makeupPalettes,makeupPartNames,makeupParts,setMakeupPart,validateMakeup,type Makeup} from '../src/makeup/makeup.ts';
import {makeupGeometry,outerLipPoints,resampleRing,strokeCount} from '../src/makeup/makeup-geometry.ts';
import {makeupUniforms} from '../src/makeup/makeup-shader.ts';
import {freshEdit,pastePhotoEdit,photoRecipeEdit,scaleRecipe,type Photo} from '../src/editor/model.ts';
import {translators} from '../src/i18n/copy.ts';
import {frontalFace} from './fixtures/face.ts';

const rosa=applyMakeupLook(undefined,makeupLooks.find(look=>look.id==='rosa')!);
const transform=(face:Face,point:(x:number,y:number)=>[number,number]):Face=>{
 const line=(contour:number[])=>Array.from({length:contour.length/2},(_,i)=>point(contour[i*2]!,contour[i*2+1]!)).flat();
 return {outline:line(face.outline),lipsOuter:line(face.lipsOuter),lipsInner:line(face.lipsInner),eyes:[line(face.eyes[0]),line(face.eyes[1])],
  brows:[line(face.brows[0]),line(face.brows[1])],noseBridge:line(face.noseBridge),noseBase:line(face.noseBase)};
};

test('stored makeup is validated field by field',()=>{
 assert.equal(validateMakeup(undefined),undefined);
 assert.equal(validateMakeup({strength:50}),undefined);
 assert.deepEqual(validateMakeup({look:'unknown',strength:400,lips:{color:'#b8323f',amount:-4},blush:{color:'red',amount:50},brows:7}),
  {strength:100,lips:{color:'#B8323F',amount:0}});
 assert.deepEqual(validateMakeup(JSON.parse(JSON.stringify(rosa))),rosa);
 assert.deepEqual(decodeEdit({...freshEdit(),makeup:rosa})?.makeup,rosa);
 assert.equal(decodeEdit({...freshEdit(),makeup:'rosa'})?.makeup,undefined);
});

test('a look sets every part and editing one part leaves the look',()=>{
 assert.equal(rosa.look,'rosa');
 assert.ok(makeupActive(rosa));
 assert.ok(!makeupActive({...rosa,strength:0}));
 assert.ok(!makeupActive(undefined));
 const edited=setMakeupPart(rosa,'lips',{color:makeupPalettes.lips[0]!,amount:80});
 assert.equal(edited.look,undefined);
 assert.equal(edited.blush,rosa.blush);
 assert.equal(setMakeupPart(undefined,'blush',{color:makeupPalettes.blush[0]!,amount:40}).strength,100);
 for(const look of makeupLooks)for(const part of makeupParts){
  const tone=look.parts[part];
  if(tone)assert.ok(makeupPalettes[part].includes(tone.color),`${look.id} uses a ${part} colour outside its palette`);
 }
});

test('makeup names are translated',()=>{
 const shared=new Set(['Natural','Coral']);
 const notices=['Rostro completo','Sin maquillaje','No se pudo analizar esta foto para buscar un rostro.','No se encontró ningún rostro en esta foto.','Buscando el rostro…'];
 const names=[...makeupLooks.map(look=>look.name),...Object.values(makeupPartNames),...notices];
 assert.deepEqual(names.filter(name=>!shared.has(name)&&translators.en(name)===name),[]);
});

test('makeup settings travel with pasted edits and presets, the face stays with its photo',()=>{
 const target:Photo={id:'a',uri:'a',preview:'a',name:'a',width:4,height:3,created:0,favorite:false,face:frontalFace,edit:{...freshEdit(),crop:'1:1'},history:[]};
 const pasted=pastePhotoEdit(target,{...freshEdit(),makeup:rosa});
 assert.deepEqual(pasted.edit.makeup,rosa);
 assert.equal(pasted.edit.crop,'1:1');
 assert.equal(pasted.face,frontalFace);
 const recipe={id:'r',name:'r',description:'',edit:{...freshEdit(),makeup:rosa},strength:50};
 assert.equal(photoRecipeEdit(target.edit,recipe).makeup?.strength,rosa.strength/2);
 assert.equal(scaleRecipe(freshEdit(),50).makeup,undefined);
});

test('detector polylines are joined into rings whatever their direction',()=>{
 assert.deepEqual(joinRing([[0,0,1,0,2,0],[2,1,1,1,0,1]]),[0,0,1,0,2,0,2,1,1,1,0,1]);
 assert.deepEqual(joinRing([[0,0,1,0,2,0],[0,1,1,1,2,1]]),[0,0,1,0,2,0,2,1,1,1,0,1]);
 assert.equal(joinRing([[0,0,1]]),undefined);
 assert.equal(joinRing('ring'),undefined);
});

test('the largest complete face is kept and photos without one report none',()=>{
 const native=(face:Face,size:number)=>({
  bounds:[0,0,size,size],outline:[face.outline],lipsOuter:[face.lipsOuter.slice(0,20),face.lipsOuter.slice(20)],lipsInner:[face.lipsInner],
  eyes:face.eyes.map(eye=>[eye]),brows:face.brows.map(brow=>[brow]),noseBridge:[face.noseBridge],noseBase:[face.noseBase],
 });
 const small=transform(frontalFace,(x,y)=>[x*.3,y*.3]);
 const incomplete={...native(frontalFace,.9),lipsOuter:[[]]};
 assert.deepEqual(pickFace({faces:[native(small,.2),native(frontalFace,.5),incomplete]}),decodeFace(frontalFace));
 assert.equal(pickFace({faces:[incomplete]}),null);
 assert.equal(pickFace({faces:[]}),null);
 assert.equal(pickFace(undefined),null);
 // Irises come only from some detectors and never decide whether a face is usable.
 const iris=(x:number)=>[x,.42,x+.012,.42,x,.408,x-.012,.42,x,.432].map(value=>Math.round(value*1e4)/1e4);
 const withIrises=pickFace({faces:[{...native(frontalFace,.5),irises:[[iris(.4)],[iris(.6)]]}]});
 assert.deepEqual(withIrises?.irises,[iris(.4),iris(.6)]);
 assert.deepEqual(pickFace({faces:[{...native(frontalFace,.5),irises:[[iris(.4)]]}]}),decodeFace(frontalFace));
 assert.deepEqual(makeupGeometry(withIrises!,1),makeupGeometry(decodeFace(frontalFace)!,1));
 assert.equal(decodeFace({...frontalFace,eyes:[frontalFace.eyes[0]]}),undefined);
 assert.equal(decodeFace({...frontalFace,outline:[0,0,Number.NaN,1,1,1,2,2,3,3]}),undefined);
});

test('rings are resampled to a fixed number of points on the same outline',()=>{
 const square=resampleRing([[0,0],[1,0],[1,1],[0,1]],8);
 assert.deepEqual(square,[[0,0],[.5,0],[1,0],[1,.5],[1,1],[.5,1],[0,1],[0,.5]]);
 assert.equal(resampleRing([[2,2],[2,2],[2,2]],5).length,5);
});

test('makeup shapes follow the face through scale, position, rotation and photo aspect',()=>{
 const base=makeupGeometry(frontalFace,1);
 assert.equal(base.lipsOuter.length,outerLipPoints*2);
 assert.equal(base.strokes.length,strokeCount*4);
 assert.equal(base.radii.length,strokeCount);
 // Cheeks sit between the eyes (y .42) and the mouth (y .62), one on each side of the nose.
 const [leftX,leftY,,, rightX,rightY]=base.cheeks as [number,number,number,number,number,number];
 assert.ok(leftX<.45&&rightX>.55,`cheeks at ${leftX} and ${rightX}`);
 assert.ok(leftY>.45&&leftY<.6&&Math.abs(leftY-rightY)<1e-6,`cheek height ${leftY}`);
 // Half the size, moved: every length halves.
 const half=makeupGeometry(transform(frontalFace,(x,y)=>[x*.5+.3,y*.5+.1]),1);
 assert.ok(Math.abs(half.cheeks[2]!-base.cheeks[2]!/2)<1e-4);
 assert.ok(Math.abs(half.feather-base.feather/2)<1e-5);
 assert.ok(Math.abs(half.cheeks[0]!-(leftX*.5+.3))<1e-4);
 // Upside down: the cheeks stay between eyes and mouth.
 const flipped=makeupGeometry(transform(frontalFace,(x,y)=>[1-x,1-y]),1);
 assert.ok(Math.abs(flipped.cheeks[1]!-(1-leftY))<1e-4,`flipped cheek height ${flipped.cheeks[1]}`);
 // The same face in a 2:1 photo: normalized x is halved, and face space undoes it.
 const wide=makeupGeometry(transform(frontalFace,(x,y)=>[x/2,y]),2);
 for(const key of ['cheeks','strokes','radii','lipsOuter'] as const)base[key].forEach((value,index)=>assert.ok(Math.abs(wide[key][index]!-value)<1e-3,`${key}[${index}]`));
});

test('makeup renders nothing without a face or without active makeup',()=>{
 const makeup:Makeup={...rosa,strength:100};
 assert.equal(makeupUniforms(makeup,null,100,100,1),undefined);
 assert.equal(makeupUniforms(makeup,undefined,100,100,1),undefined);
 assert.equal(makeupUniforms(undefined,frontalFace,100,100,1),undefined);
 assert.equal(makeupUniforms({...makeup,strength:0},frontalFace,100,100,1),undefined);
 const values=makeupUniforms({...makeup,strength:50},frontalFace,100,100,1)!;
 assert.equal(values.lipColor![3],.3);
 assert.deepEqual(values.contourColor,[0,0,0,0]);
 // Uniforms do not depend on the output size beyond `size`, so preview, tiles and export share shapes.
 const large=makeupUniforms({...makeup,strength:50},frontalFace,4000,4000,1)!;
 assert.deepEqual({...large,size:0},{...values,size:0});
});

test('eye makeup sits between each eye and its own brow, and the liner wing points outwards',()=>{
 // Brows listed in the opposite order of the eyes, as a detector may report them.
 const swapped:Face={...frontalFace,brows:[frontalFace.brows[1],frontalFace.brows[0]]};
 for(const face of [frontalFace,swapped]){
  const geometry=makeupGeometry(face,1);
  for(const eye of [0,1]){
   const eyeX=eye===0?.4:.6;
   const [lidX,lidY]=geometry.lids.slice(eye*4,eye*4+2) as [number,number];
   assert.ok(Math.abs(lidX-eyeX)<.03,`lid ${eye} at x ${lidX}`);
   assert.ok(lidY>.375&&lidY<.42,`lid ${eye} at y ${lidY}`);
   const [fromX,fromY,toX,toY]=geometry.wings.slice(eye*4,eye*4+4) as [number,number,number,number];
   assert.ok(Math.abs(toX-.5)>Math.abs(fromX-.5)&&toY<fromY,`wing ${eye} from ${fromX},${fromY} to ${toX},${toY}`);
   const brow=geometry.browRings.slice(eye*20,eye*20+20).filter((_,index)=>index%2===0);
   assert.ok(brow.every(x=>Math.abs(x-eyeX)<.06),`brow ${eye} belongs to the other eye`);
  }
 }
});
