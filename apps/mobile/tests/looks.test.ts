import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import path from 'node:path';
import {expect,test} from 'bun:test';
import CanvasKitInit from 'canvaskit-wasm';
import {colombiaLooks} from '../src/editor/colombia-looks';
import {decodeEdit} from '../src/editor/edit-codec';
import {applyPhotoRecipe,bands,categories,clamp,effective,freshEdit,line,pastedEdit,presets,recipeNumericKeys,type Edit,type Photo,type Recipe} from '../src/editor/model';
import {hasTranslation} from '../src/i18n/copy';
import {decodePresetQr,encodePresetQr} from '../src/presets/preset-qr';
import {decodeRecipe,portableRecipe} from '../src/presets/recipe-file';
import {singleSampleSource,uniforms} from '../src/render/shader';

const channels=['RGB','R','G','B'] as const;
const older=presets.filter(preset=>preset.category!=='Colombia');
const look=(filter:string,intensity=100):Edit=>({...freshEdit(),filter,intensity});
/** An edit with curves, colors and sliders of its own, as a saved photo can have. */
const personal=():Edit=>({...freshEdit(),contrast:12,temperature:-90,curves:{...freshEdit().curves,RGB:[.04,.22,.53,.8,.98],B:[0,.3,.5,.7,1]},
 luminanceCurve:[0,.2,.5,.8,1],hsl:{...freshEdit().hsl,Azul:[10,-20,5],Naranja:[0,95,0]}});

test('the older presets keep their order and values',()=>{
 expect(older.length).toBe(77);
 // Saved edits store only the id of the preset, so a different value would change them.
 expect(createHash('sha256').update(JSON.stringify(older)).digest('hex')).toBe('f5dddcf17f5c9b53a790464d476119601cf4d368223d327ebbdbcaf670e805f8');
});

test('the older presets still add only their sliders to an edit',()=>{
 for(const {id,values} of older)for(const intensity of [0,33,80,100])for(const base of [freshEdit(),personal()]){
  const edit={...base,filter:id,intensity};
  const expected={...edit};
  for(const key of recipeNumericKeys){
   const value=values[key];
   if(value!==undefined)expected[key]=clamp(edit[key]+value*intensity/100,-100,100);
  }
  expect(effective(edit)).toEqual(expected);
 }
});

test('a look goes from the original at 0 to its full values at 100',()=>{
 for(const {id,values} of colombiaLooks){
  expect(effective(look(id,0))).toEqual(look(id,0));
  const own={...personal(),filter:id,intensity:0};
  expect(effective(own)).toEqual(own);
  const full=effective(look(id)),half=effective(look(id,50));
  for(const key of recipeNumericKeys)expect(full[key]).toBeCloseTo(values[key]??0,10);
  for(const channel of channels)line.forEach((neutral,index)=>{
   const point=values.curves?.[channel]?.[index]??neutral;
   expect(full.curves[channel][index]).toBeCloseTo(point,10);
   expect(half.curves[channel][index]).toBeCloseTo((point+neutral)/2,10);
  });
  for(const band of bands)(values.hsl?.[band]??[0,0,0]).forEach((value,index)=>{
   expect(full.hsl[band][index]).toBeCloseTo(value,10);
   expect(half.hsl[band][index]).toBeCloseTo(value/2,10);
  });
 }
});

test('a look adds to the curves and colors of the user without mutating them',()=>{
 const edit={...personal(),filter:'co-arrecife',intensity:100},before=structuredClone(edit),released=structuredClone(colombiaLooks);
 const result=effective(edit);
 expect(edit).toEqual(before);
 expect(colombiaLooks).toEqual(released);
 expect(result.curves.R).toEqual(effective(look('co-arrecife')).curves.R);
 expect(result.luminanceCurve).toEqual(edit.luminanceCurve);
 expect(result.hsl.Azul).toEqual([-17,10,15]);
 expect(result.curves.RGB).not.toEqual(edit.curves.RGB);
 const inverted=effective({...look('co-arrecife'),curves:{...freshEdit().curves,RGB:[1,.75,.5,.25,0]}}).curves.RGB;
 expect(inverted.every((point,index)=>index===0||point<inverted[index-1]!)).toBe(true);
 const sum=effective({...personal(),filter:'co-salina',intensity:100,hsl:{...freshEdit().hsl,Azul:[0,-50,0]}});
 expect(sum.hsl.Azul[1]).toBe(-100);
});

test('the looks have their own category, valid values and translations',()=>{
 expect(colombiaLooks.length).toBe(6);
 expect(categories).toContain('Colombia');
 for(const {id,name,category,description,values} of colombiaLooks){
  expect(presets.some(preset=>preset.id===id)).toBe(true);
  for(const text of [name,category,description])expect(hasTranslation(text)).toBe(true);
  // Imports go through the same limits, so a look that fits them can be saved as a preset.
  const full=effective(look(id));
  expect(decodeEdit(JSON.parse(JSON.stringify(full)))).toEqual({...full,filter:id});
  for(const curve of Object.values(values.curves??{})){
   expect(curve.length).toBe(line.length);
   expect(curve.every((point,index)=>index===0||point>curve[index-1]!)).toBe(true);
  }
 }
});

test('a look survives saving, preset files, QR codes, pasting and batches',()=>{
 for(const {id,name} of colombiaLooks){
  const recipe:Recipe={id:'local',name,description:'',category:'Colombia',edit:look(id,70)};
  const rendered=effective(recipe.edit);
  expect(effective(decodeEdit(JSON.parse(JSON.stringify(recipe.edit)))!)).toEqual(rendered);
  expect(effective(decodePresetQr(encodePresetQr(recipe,'')).edit)).toEqual(rendered);
  expect(effective(decodeRecipe(portableRecipe(recipe)).edit).curves).toEqual(rendered.curves);
  expect(effective(pastedEdit(freshEdit(),recipe.edit)).hsl).toEqual(rendered.hsl);
  const photo:Photo={id:'1',uri:'a',preview:'b',name:'foto',width:10,height:10,created:1,favorite:false,edit:freshEdit(),history:[]};
  expect(effective(applyPhotoRecipe(photo,{...recipe,strength:50}).edit).curves).toEqual(effective(look(id,35)).curves);
 }
});

const require=createRequire(import.meta.url);
const ck=await CanvasKitInit({locateFile:file=>path.join(path.dirname(require.resolve('canvaskit-wasm')),file)});
const effect=ck.RuntimeEffect.Make(singleSampleSource)!;
const skin=[[245,214,190],[224,172,136],[190,130,95],[141,85,54],[92,56,38]];
const scene=[...skin,[120,150,200],[60,110,120],[70,100,45],[150,160,60],[200,60,50],[24,24,26],[90,90,90],[160,160,160],[235,235,235]];
const info={width:scene.length,height:1,colorType:ck.ColorType.RGBA_8888,alphaType:ck.AlphaType.Unpremul,colorSpace:ck.ColorSpace.SRGB};
/** Renders one pixel per color, without grain or vignette, which depend on the position. */
function render(edit:Edit){
 const own=effective(edit);
 const values:Record<string,number[]>=uniforms({...edit,grain:edit.grain-own.grain,vignette:edit.vignette-own.vignette},scene.length,1,scene.length,1);
 const image=ck.MakeImage(info,Uint8Array.from(scene.flatMap(color=>[...color,255])),scene.length*4)!;
 const child=image.makeShaderOptions(ck.TileMode.Clamp,ck.TileMode.Clamp,ck.FilterMode.Nearest,ck.MipmapMode.None);
 const shader=effect.makeShaderWithChildren(Array.from({length:effect.getUniformCount()},(_,index)=>values[effect.getUniformName(index)]!).flat(),[child]);
 const surface=ck.MakeSurface(scene.length,1)!,paint=new ck.Paint();
 paint.setShader(shader);
 surface.getCanvas().drawPaint(paint);
 const shot=surface.makeImageSnapshot(),bytes=shot.readPixels(0,0,info) as Uint8Array;
 for(const item of [shot,surface,paint,shader,child,image])item.delete();
 return scene.map((_,index)=>Array.from(bytes.slice(index*4,index*4+3)));
}
const distance=(a:number[][],b:number[][])=>a.reduce((sum,color,index)=>sum+Math.hypot(...color.map((value,channel)=>value-b[index]![channel]!)),0)/a.length;

test('the shader leaves the photo alone at 0 and separates every look from the rest at 100',()=>{
 const original=render(freshEdit());
 for(const {id} of colombiaLooks)expect(render(look(id,0))).toEqual(original);
 const rendered=presets.map(preset=>({id:preset.id,pixels:render(look(preset.id))}));
 for(const {id} of colombiaLooks){
  const own=rendered.find(item=>item.id===id)!.pixels;
  const nearest=rendered.filter(item=>item.id!==id).map(item=>({id:item.id,by:distance(own,item.pixels)})).sort((a,b)=>a.by-b.by)[0]!;
  expect({look:id,nearest:nearest.id,separate:nearest.by>6}).toEqual({look:id,nearest:nearest.id,separate:true});
 }
});

test('light and dark skin stays warm and keeps its order from light to dark in the color looks',()=>{
 for(const {id,values} of colombiaLooks){
  if(values.saturation===-100)continue;
  const tones=render(look(id)).slice(0,skin.length);
  tones.forEach(([r,g,b],index)=>{
   const hue=60*(g!-b!)/(r!-b!);
   expect({id,index,warm:r!>g!&&g!>b!&&hue>8&&hue<40&&(r!-b!)/r!>.12}).toEqual({id,index,warm:true});
   if(index)expect(r!).toBeLessThan(tones[index-1]![0]!);
  });
 }
});

test('the black and white look keeps far less color than its siblings at the default intensity',()=>{
 const color=(id:string,intensity:number)=>Math.max(...render(look(id,intensity)).map(pixel=>Math.max(...pixel)-Math.min(...pixel)));
 expect(color('co-salina',100)).toBeLessThanOrEqual(8);
 expect(color('co-salina',80)).toBeLessThan(color('BW1',80)*.6);
});
