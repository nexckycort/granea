import {createHash} from 'node:crypto';
import {expect,test} from 'bun:test';
import {createCanvasKit} from './fixtures/canvaskit';
import {neutralPortrait,coast,coolPortrait,chromatic,chromaticEight,warmPortrait} from '../src/editor/coastal-looks';
import {tropicalLooks} from '../src/editor/tropical-looks';
import {travelLooks} from '../src/editor/travel-looks';
import {colombiaLooks} from '../src/editor/colombia-looks';
import {decodeEdit} from '../src/editor/edit-codec';
import {applyPhotoRecipe,bands,categories,clamp,effective,freshEdit,line,pastedEdit,presets,recipeNumericKeys,type Edit,type Photo,type Recipe} from '../src/editor/model';
import {hasTranslation} from '../src/i18n/copy';
import {decodePresetQr,encodePresetQr} from '../src/presets/preset-qr';
import {decodeRecipe,portableRecipe} from '../src/presets/recipe-file';
import {singleSampleSource,uniforms} from '../src/render/shader';

const channels=['RGB','R','G','B'] as const;
const looks:typeof colombiaLooks=[...colombiaLooks,...tropicalLooks,...travelLooks,neutralPortrait,coast,coolPortrait,chromatic,chromaticEight,warmPortrait];
const older=presets.filter(preset=>!looks.includes(preset));
const look=(filter:string,intensity=100):Edit=>({...freshEdit(),filter,intensity});
/** An edit with curves, colors and sliders of its own, as a saved photo can have. */
const personal=():Edit=>({...freshEdit(),contrast:12,temperature:-90,curves:{...freshEdit().curves,RGB:[.04,.22,.53,.8,.98],B:[0,.3,.5,.7,1]},
 luminanceCurve:[0,.2,.5,.8,1],hsl:{...freshEdit().hsl,Azul:[10,-20,5],Naranja:[0,95,0]}});

test('the older presets keep their order and values',()=>{
 expect(older.length).toBe(71);
 // Saved edits store only the id of the preset, so a different value would change them.
 expect(createHash('sha256').update(JSON.stringify(older)).digest('hex')).toBe('256eaf56e0f4df31395b5aeb11587856873532ab2f56ae9e6d617134a332a75b');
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
 for(const {id,values} of looks){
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
 expect(categories).toContain('Tropical');
 expect(categories).toContain('Viaje');
 expect(travelLooks.length).toBe(5);
 for(const {id,name,category,description,values} of looks){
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
 for(const {id,name,category} of looks){
  const recipe:Recipe={id:'local',name,description:'',category,edit:look(id,70)};
  const rendered=effective(recipe.edit);
  expect(effective(decodeEdit(JSON.parse(JSON.stringify(recipe.edit)))!)).toEqual(rendered);
  expect(effective(decodePresetQr(encodePresetQr(recipe,'')).edit)).toEqual(rendered);
  expect(effective(decodeRecipe(portableRecipe(recipe)).edit).curves).toEqual(rendered.curves);
  expect(effective(pastedEdit(freshEdit(),recipe.edit)).hsl).toEqual(rendered.hsl);
  const photo:Photo={id:'1',uri:'a',preview:'b',name:'foto',width:10,height:10,created:1,favorite:false,edit:freshEdit(),history:[]};
  expect(effective(applyPhotoRecipe(photo,{...recipe,strength:50}).edit).curves).toEqual(effective(look(id,35)).curves);
 }
});

const ck=await createCanvasKit();
const effect=ck.RuntimeEffect.Make(singleSampleSource)!;
const skin=[[245,214,190],[224,172,136],[190,130,95],[141,85,54],[92,56,38]];
const scene=[...skin,[120,150,200],[60,110,120],[70,100,45],[150,160,60],[200,60,50],[24,24,26],[90,90,90],[160,160,160],[235,235,235]];
const pixelInfo={height:1,colorType:ck.ColorType.RGBA_8888,alphaType:ck.AlphaType.Unpremul,colorSpace:ck.ColorSpace.SRGB};
/** Renders one pixel per color, without grain or vignette, which depend on the position. */
function render(edit:Edit,colors=scene){
 const info={...pixelInfo,width:colors.length};
 const own=effective(edit);
 const values:Record<string,number[]>=uniforms({...edit,grain:edit.grain-own.grain,vignette:edit.vignette-own.vignette},colors.length,1,colors.length,1);
 const image=ck.MakeImage(info,Uint8Array.from(colors.flatMap(color=>[...color,255])),colors.length*4)!;
 const child=image.makeShaderOptions(ck.TileMode.Clamp,ck.TileMode.Clamp,ck.FilterMode.Nearest,ck.MipmapMode.None);
 const shader=effect.makeShaderWithChildren(Array.from({length:effect.getUniformCount()},(_,index)=>values[effect.getUniformName(index)]!).flat(),[child]);
 const surface=ck.MakeSurface(colors.length,1)!,paint=new ck.Paint();
 paint.setShader(shader);
 surface.getCanvas().drawPaint(paint);
 const shot=surface.makeImageSnapshot(),bytes=shot.readPixels(0,0,info) as Uint8Array;
 for(const item of [shot,surface,paint,shader,child,image])item.delete();
 return colors.map((_,index)=>Array.from(bytes.slice(index*4,index*4+3)));
}
const distance=(a:number[][],b:number[][])=>a.reduce((sum,color,index)=>sum+Math.hypot(...color.map((value,channel)=>value-b[index]![channel]!)),0)/a.length;

test('the shader leaves the photo alone at 0 and separates every look from the rest at 100',()=>{
 const original=render(freshEdit());
 for(const {id} of looks)expect(render(look(id,0))).toEqual(original);
 const rendered=presets.map(preset=>({id:preset.id,pixels:render(look(preset.id))}));
 for(const {id} of looks){
  const own=rendered.find(item=>item.id===id)!.pixels;
  const nearest=rendered.filter(item=>item.id!==id).map(item=>({id:item.id,by:distance(own,item.pixels)})).sort((a,b)=>a.by-b.by)[0]!;
  expect({look:id,nearest:nearest.id,separate:nearest.by>6}).toEqual({look:id,nearest:nearest.id,separate:true});
 }
});

test('light and dark skin stays warm and keeps its order from light to dark in the color looks',()=>{
 for(const {id,values} of looks){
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

// sRGB samples from the reference pairs. JPEG and screenshot scaling shift individual channels.
test('the original filter IDs reproduce the reference colors at full intensity',()=>{
 const samples=[
  {id:'G8',name:'G8 / WARM PORTRAIT',input:[[63,116,193],[252,253,254],[19,20,30],[160,156,157]],target:[[35,134,178],[255,247,236],[20,21,23],[188,166,147]]},
  {id:'C8',name:'C8 / Chromatic',input:[[178,195,203],[25,53,74],[107,130,113],[117,119,114]],target:[[163,189,193],[27,50,64],[97,130,123],[126,128,124]]},
  {id:'C7',name:'C7 / Chromatic',input:[[162,172,186],[248,227,199],[81,50,36],[17,23,38],[0,126,243]],target:[[158,181,191],[229,219,198],[79,43,28],[13,25,24],[32,139,218]]},
  {id:'G6',name:'G6 / NEUTRAL PORTRAIT',input:[[152,173,195],[103,132,132],[114,67,52]],target:[[163,193,221],[80,147,153],[134,69,47]]},
  {id:'G4',name:'G4 / COOL PORTRAIT',input:[[198,213,226],[104,68,65],[22,24,27]],target:[[173,218,243],[131,88,72],[20,23,30]]},
  {id:'L9',name:'L9 / Coast',input:[[165,187,207],[70,69,39],[76,80,60]],target:[[171,206,236],[72,62,21],[86,79,41]]},
 ];
 for(const {id,name,input,target} of samples){
  expect(presets.filter(item=>item.id===id).map(item=>item.name)).toEqual([name]);
  const pixels=render(look(id),input);
  expect(distance(pixels,target)).toBeLessThan(7);
  expect(render(look(id,0),input)).toEqual(input);
 }
});

test('Panela follows daylight and shade references while saved edits keep the first grade',()=>{
 const [panela]=travelLooks;
 expect(presets.filter(p=>p.name==='Panela')).toEqual([panela]);
 const input=[[227,188,132],[194,131,55],[104,135,177],[60,51,54],[166,120,119],[196,164,159],[10,19,26],[179,135,134]];
 const target=[[233,207,161],[206,152,64],[118,156,194],[61,53,56],[199,157,157],[220,201,198],[15,17,21],[209,174,174]];
 expect(distance(render(look(panela.id),input),target)).toBeLessThan(9);
 const saved=decodeEdit(JSON.parse(JSON.stringify(look('via-panela'))))!;
 expect(saved.filter).toBe('via-panela');
 expect(render(saved,input.slice(0,3))).toEqual([[244,198,98],[230,127,26],[108,138,152]]);
});

test('Recreo 00 matches skin, sky and shadows in both portraits and preserves the saved grade',()=>{
 const recreo=travelLooks.find(p=>p.name==='Recreo 00')!;
 expect(presets.filter(p=>p.name==='Recreo 00')).toEqual([recreo]);
 const input=[[227,188,132],[194,131,55],[226,177,102],[104,135,177],[154,171,194],[60,51,54],[193,166,158],[166,120,119],[24,33,45],[185,117,139]];
 const target=[[241,210,165],[229,165,61],[244,198,126],[75,141,188],[161,188,209],[51,52,59],[213,188,179],[192,151,141],[10,33,45],[212,125,128]];
 expect(distance(render(look(recreo.id),input),target)).toBeLessThan(9);
 const saved=decodeEdit(JSON.parse(JSON.stringify(look('via-recreo'))))!;
 expect(saved.filter).toBe('via-recreo');
 expect(render(saved,input.slice(0,3))).toEqual([[239,204,138],[226,150,60],[239,192,106]]);
});

test('Cordillera follows woodland and indoor colors without changing saved edits',()=>{
 const cordillera=travelLooks.find(p=>p.name==='Cordillera')!;
 expect(presets.filter(p=>p.name==='Cordillera')).toEqual([cordillera]);
 const input=[[230,160,116],[251,180,150],[254,185,163],[129,135,32],[143,142,84],[72,86,48],[238,204,168],[158,127,98],[84,113,137],[166,137,145],[100,88,124]];
 const target=[[247,183,140],[250,199,170],[249,200,176],[80,112,67],[123,135,101],[49,74,56],[243,215,191],[177,142,106],[72,106,125],[182,147,145],[120,91,121]];
 expect(distance(render(look(cordillera.id),input),target)).toBeLessThan(11);
 const saved=decodeEdit(JSON.parse(JSON.stringify(look('via-cordillera'))))!;
 expect(saved.filter).toBe('via-cordillera');
 expect(render(saved,input.slice(0,3))).toEqual([[244,175,121],[251,202,171],[251,207,188]]);
});
