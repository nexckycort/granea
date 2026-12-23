import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import path from 'node:path';
import {test} from 'bun:test';
import CanvasKitInit from 'canvaskit-wasm';
import {addStep,freshEdit,pastePhotoEdit,photoRecipeEdit,type Edit,type Photo} from '../src/editor/model';
import {panelHistory,startPanel} from '../src/editor/panel-history';
import {recoverySnapshot} from '../src/editor/recovery';
import {blank} from '../src/library/library-codec';
import {lenses,neutralEyes} from '../src/makeup/eye-tools';
import type {Face,PhotoFace} from '../src/makeup/face';
import {applyMakeupLook,makeupLooks,type Makeup} from '../src/makeup/makeup';
import {cosmeticsSource,groupCosmeticsSource,groupShaderSource,makeupShaderSource,makeupUniforms,maxFaces,retouchPlan,type RetouchPlan} from '../src/makeup/makeup-shader';
import {eyeSharpness,personRetouch,setPersonRetouch,shareableEdit} from '../src/makeup/person-edit';
import {frontalFace} from './fixtures/face';

const require=createRequire(import.meta.url);
const CK=await CanvasKitInit({locateFile:file=>path.join(path.dirname(require.resolve('canvaskit-wasm')),file)});
const sources=new Map([makeupShaderSource,cosmeticsSource,groupShaderSource,groupCosmeticsSource]
 .map(source=>[source,CK.RuntimeEffect.Make(source,error=>{throw new Error(error);})!]));
const photoFx=CK.RuntimeEffect.Make(`
uniform float2 size;
half4 main(float2 p){
 float2 uv=p/size;
 return half4(half3(float3(.72,.55,.46)+.12*sin(uv.x*90.)*cos(uv.y*70.)),1.);
}`)!;

/** The fixture face scaled and moved so its centre lands on `x`, `y`, with irises. */
function person(x:number,y:number,scale:number):Face{
 const line=(contour:number[])=>contour.map((value,index)=>(value-.5)*scale+(index%2?y:x));
 return {outline:line(frontalFace.outline),lipsOuter:line(frontalFace.lipsOuter),lipsInner:line(frontalFace.lipsInner),
  eyes:[line(frontalFace.eyes[0]),line(frontalFace.eyes[1])],brows:[line(frontalFace.brows[0]),line(frontalFace.brows[1])],
  noseBridge:line(frontalFace.noseBridge),noseBase:line(frontalFace.noseBase),
  irises:[.4,.6].map(cx=>line([cx,.42,cx+.016,.42,cx,.436,cx-.016,.42,cx,.404])) as Face['irises']};
}
const left=person(.27,.5,.7),right=person(.75,.45,.6);
const face:PhotoFace={...left,others:[{id:'right',...right}]};
const night:Makeup={...applyMakeupLook(undefined,makeupLooks.find(look=>look.id==='noche')!),strength:100};
const peach:Makeup={...applyMakeupLook(undefined,makeupLooks.find(look=>look.id==='durazno')!),strength:100};
const eyes={color:lenses[3]!.color,lens:90,brightness:40,sharpness:60,whites:50,catchlight:70};
const both:Edit={...freshEdit(),makeup:night,eyes:{...neutralEyes,brightness:60},people:[{id:'right',makeup:peach,eyes}]};

// Several faces cost seconds on a CPU rasterizer, more on a busy machine.
const rendering=60000;
type Window={x:number;y:number;width:number;height:number};
function render(plans:(RetouchPlan|undefined)[],width:number,height:number,window:Window={x:0,y:0,width,height}){
 let shader=photoFx.makeShader([width,height]);
 for(const plan of plans){
  if(!plan)continue;
  const effect=sources.get(plan.source)!;
  const children=[shader];
  if(plan.table){
   const {bytes,width:w,height:h}=plan.table;
   const image=CK.MakeImage({width:w,height:h,colorType:CK.ColorType.RGBA_8888,alphaType:CK.AlphaType.Opaque,colorSpace:CK.ColorSpace.SRGB},bytes,w*4)!;
   children.push(image.makeShaderOptions(CK.TileMode.Clamp,CK.TileMode.Clamp,CK.FilterMode.Nearest,CK.MipmapMode.None));
  }
  shader=effect.makeShaderWithChildren(Array.from({length:effect.getUniformCount()},(_,i)=>plan.uniforms[effect.getUniformName(i)]!).flat(),children);
 }
 const surface=CK.MakeSurface(window.width,window.height)!,paint=new CK.Paint();
 paint.setShader(shader);
 const canvas=surface.getCanvas();
 canvas.translate(-window.x,-window.y);
 canvas.drawRect(CK.XYWHRect(window.x,window.y,window.width,window.height),paint);
 const image=surface.makeImageSnapshot();
 const pixels=image.readPixels(0,0,{width:window.width,height:window.height,colorType:CK.ColorType.RGBA_8888,alphaType:CK.AlphaType.Unpremul,colorSpace:CK.ColorSpace.SRGB});
 image.delete();surface.delete();paint.delete();
 assert.ok(pixels instanceof Uint8Array);
 return pixels;
}
const plan=(edit:Edit,width:number,height:number,target:PhotoFace|null=face)=>retouchPlan(edit,target,width,height,width/height);
function difference(a:Uint8Array,b:Uint8Array){
 let worst=0,sum=0;
 a.forEach((value,index)=>{const delta=Math.abs(value-b[index]!);worst=Math.max(worst,delta);sum+=delta;});
 return {worst,mean:sum/a.length};
}

test('two people are drawn at once and each looks as when retouched alone',()=>{
 const width=240,height=180;
 const group=plan(both,width,height)!;
 assert.equal(group.source,groupShaderSource);
 assert.equal(group.table?.height,2);
 const together=render([group],width,height),bare=render([],width,height);
 // The reference runs the shader for one face over each person in turn.
 const single=(target:Face,makeup?:Makeup,look?:Edit['eyes']):RetouchPlan=>
  ({samples:5,source:makeupShaderSource,uniforms:makeupUniforms(makeup,target,width,height,width/height,look)!});
 const reference=render([single(left,night,both.eyes),single(right,peach,eyes)],width,height);
 const {worst,mean}=difference(together,reference);
 assert.ok(mean<.1&&worst<=10,`several faces differ from one by ${worst} at most and ${mean} on average`);
 for(const [name,x] of [['left',0],['right',width/2]] as const){
  const half:Window={x,y:0,width:width/2,height};
  const effect=difference(render([group],width,height,half),render([],width,height,half));
  assert.ok(effect.worst>60,`${name} is not retouched: ${effect.worst}`);
 }
 assert.deepEqual(together.slice(0,width*4),bare.slice(0,width*4));
},rendering);

test('changing one person leaves the pixels of the other alone',()=>{
 const width=320,height=240,window:Window={x:0,y:0,width:144,height};
 const changed=setPersonRetouch(both,'right',{makeup:night,eyes:undefined});
 assert.deepEqual(render([plan(changed,width,height)],width,height,window),render([plan(both,width,height)],width,height,window));
},rendering);

test('several faces land on the same place in a preview, a 4× export and its tiles',()=>{
 for(const [x,y] of [[200,300],[470,250]] as const){
  const small=render([plan(both,800,600)],800,600,{x,y,width:24,height:24});
  const window={x:x*4,y:y*4,width:96,height:96};
  const large=render([plan(both,3200,2400)],3200,2400,window);
  let sum=0;
  for(let row=0;row<24;row++)for(let column=0;column<24;column++)for(let channel=0;channel<3;channel++){
   let block=0;
   for(let dy=0;dy<4;dy++)for(let dx=0;dx<4;dx++)block+=large[((row*4+dy)*96+column*4+dx)*4+channel]!;
   sum+=Math.abs(block/16-small[(row*24+column)*4+channel]!);
  }
  assert.ok(sum/24/24/3<1.5,`preview and export differ by ${sum/24/24/3} at ${x},${y}`);
  const tile=render([plan(both,3200,2400)],3200,2400,{...window,x:window.x+48,width:48});
  for(let row=0;row<96;row+=17)assert.deepEqual(tile.slice(row*48*4,(row+1)*48*4),large.slice((row*96+48)*4,(row+1)*96*4));
 }
},rendering);

test('one retouched face keeps the shader and pixels saved edits were made with',()=>{
 const main=plan({...freshEdit(),makeup:night},400,300)!;
 assert.equal(main.source,cosmeticsSource);
 assert.deepEqual(main.uniforms,makeupUniforms(night,left,400,300,400/300));
 const other=plan({...freshEdit(),people:[{id:'right',makeup:night}]},400,300)!;
 assert.equal(other.table,undefined);
 assert.deepEqual(other.uniforms.box,makeupUniforms(night,right,400,300,400/300)!.box);
 assert.equal(plan({...both,eyes:undefined,people:[{id:'right',makeup:peach}]},400,300)!.source,groupCosmeticsSource);
 assert.equal(plan(both,400,300,null),undefined);
 // Settings of someone without landmarks draw nothing.
 assert.equal(plan({...freshEdit(),people:[{id:'gone',makeup:night}]},400,300),undefined);
});

test('a full group stays in one shader with a fixed number of uniforms',()=>{
 const others=Array.from({length:maxFaces-1},(_,index)=>({id:String(index),...person(.1+index*.08,.5,.1)}));
 const crowd={...freshEdit(),makeup:night,people:others.map(({id})=>({id,makeup:peach,eyes}))};
 const group=plan(crowd,640,480,{...left,others})!;
 assert.equal(group.table?.height,maxFaces);
 assert.equal(Object.values(group.uniforms).flat().length,plan(both,640,480)!.uniforms.boxes!.length+3);
 const window={x:32,y:200,width:560,height:60};
 const painted=render([group],640,480,window),bare=render([],640,480,window);
 // Everyone is painted, including where the boxes of neighbours overlap.
 others.forEach((_,index)=>{
  const x=Math.round((.1+index*.08)*640)-window.x,mouth=Math.round((.5+.12*.1)*480)-window.y;
  const at=(mouth*window.width+x)*4;
  assert.ok(difference(painted.slice(at-32,at+32),bare.slice(at-32,at+32)).worst>15,`person ${index} is not retouched`);
 });
},rendering);

test('each person has their own settings, which undo, cancel and clear on their own',()=>{
 let draft=startPanel({...freshEdit(),makeup:night});
 const base=draft.edit;
 const edit=(id:string|undefined,patch:Parameters<typeof setPersonRetouch>[2])=>{
  draft=panelHistory(draft,{type:'change',update:value=>setPersonRetouch(value,id,patch),gesture:null});
 };
 edit('right',{makeup:peach});
 edit('right',{eyes});
 edit(undefined,{eyes:{...neutralEyes,whites:30}});
 assert.deepEqual(personRetouch(draft.edit,'right'),{id:'right',makeup:peach,eyes});
 assert.equal(draft.edit.makeup,night);
 assert.equal(eyeSharpness(draft.edit),eyes.sharpness);
 draft=panelHistory(draft,{type:'undo'});
 draft=panelHistory(draft,{type:'undo'});
 assert.deepEqual(draft.edit.people,[{id:'right',makeup:peach}]);
 draft=panelHistory(draft,{type:'undo'});
 assert.equal(draft.edit,base);
 draft=panelHistory(draft,{type:'redo'});
 edit('right',{makeup:undefined});
 assert.equal(draft.edit.people,undefined);
 assert.deepEqual(personRetouch(draft.edit,'right'),{});
});

const photo:Photo={id:'a',uri:'a',preview:'a',name:'a',width:4,height:3,created:0,favorite:false,face,edit:both,history:[{name:'Original',edit:freshEdit(),time:0}]};
test('people stay with their photo when looks are pasted, shared or saved as presets',()=>{
 const pasted=pastePhotoEdit(photo,{...freshEdit(),makeup:peach,people:[{id:'stranger',makeup:night}]});
 assert.equal(pasted.edit.makeup,peach);
 assert.equal(pasted.edit.people,both.people);
 assert.equal(photoRecipeEdit(both,{id:'r',name:'r',description:'',edit:freshEdit()}).people,both.people);
 const shared=shareableEdit(both);
 assert.ok(!('people' in shared));
 assert.equal(shared.makeup,night);
 // A look that only someone else wears can still be shared.
 assert.deepEqual(shareableEdit({...freshEdit(),people:both.people}),{...freshEdit(),makeup:peach,eyes});
 const plain=freshEdit();
 assert.equal(shareableEdit(plain),plain);
});

test('an interrupted session recovers the settings and landmarks of a new person',()=>{
 const base:Photo={...photo,face:left,edit:freshEdit()};
 const library={...blank,photos:[base]};
 const recovered=recoverySnapshot(library,{base,edit:both,face}).photos[0]!;
 assert.equal(recovered.edit,both);
 assert.equal(recovered.face,face);
 assert.equal(library.photos[0],base);
 const saved=addStep(photo,setPersonRetouch(both,'right',{eyes:undefined}),'Ojos');
 assert.deepEqual(saved.history.at(-1)?.edit.people,[{id:'right',makeup:peach,eyes:undefined}]);
});
