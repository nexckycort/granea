import assert from 'node:assert/strict';
import {test} from 'bun:test';
import {createCanvasKit} from './fixtures/canvaskit';
import {freshEdit,type Edit} from '../src/editor/model.ts';
import {lightKinds} from '../src/camera/viewfinder-look';
import {lightId} from '../src/layers/layer-lights';
import type {EffectId} from '../src/layers/layers';
import {newMask} from '../src/masks/mask-model';
import {editShaderSource,editVariant,needsNeighbors,singleSampleSource,shaderSource,uniforms} from '../src/render/shader.ts';
import {cosmeticsSource,makeupShaderSource,makeupUniforms} from '../src/makeup/makeup-shader.ts';
import {applyMakeupLook,makeupLooks,makeupPalettes,makeupParts,setMakeupPart,type Makeup} from '../src/makeup/makeup.ts';
import {frontalFace} from './fixtures/face.ts';
import {eyesActive,neutralEyes,lenses,eyeTools,type EyeEdit} from '../src/makeup/eye-tools';
import {pickFace,type Face} from '../src/makeup/face.ts';

const CK=await createCanvasKit();
const fx=CK.RuntimeEffect.Make(shaderSource)!;
const singleFx=CK.RuntimeEffect.Make(singleSampleSource)!;
const cosmeticsFx=CK.RuntimeEffect.Make(cosmeticsSource)!;
const makeupFx=CK.RuntimeEffect.Make(makeupShaderSource,error=>{throw new Error(error);})!;
// Sources are procedural and defined in normalized coordinates, like a photo scaled to the output.
const source=CK.RuntimeEffect.Make(`
uniform float2 size;
uniform float3 fill;
uniform float stripes;
half4 main(float2 p){
 float2 uv=p/size;
 if(stripes<0.)return half4(float3(.3+.4*step(.5,fract(-uv.x*stripes))),1.);
 if(stripes>0.)return half4(float3(step(.5,fract(uv.x*stripes))),1.);
 return half4(fill,1.);
}`)!;

type Window={x:number;y:number;width:number;height:number};
/**
 * Renders the edit for an output of the given size and returns RGBA bytes. A window renders only part
 * of a large output, which keeps CPU tests of 12 MP-scale behaviour fast.
 */
function render(edit:Edit,width:number,height:number,options:{flat?:number[];stripes?:number;face?:Face|null;reference?:boolean}={},window:Window={x:0,y:0,width,height}){
 const plain=source.makeShader([width,height,...(options.flat??[.5,.5,.5]),options.stripes??0]);
 const pack=(effect:typeof fx,values:Record<string,number[]>)=>Array.from({length:effect.getUniformCount()},(_,i)=>values[effect.getUniformName(i)]!).flat();
 // Makeup wraps the photo before the edit shader, as in the engine.
 const painted=makeupUniforms(edit.makeup,options.face,width,height,width/height,edit.eyes);
 const painter=options.reference||eyesActive(edit.eyes)?makeupFx:cosmeticsFx;
 const child=painted?painter.makeShaderWithChildren(pack(painter,painted),[plain]):plain;
 const u=uniforms(edit,width,height,width,height);
 const grading=edit.masks?CK.RuntimeEffect.Make(editShaderSource(editVariant(u)))!:options.reference||needsNeighbors(u)?fx:singleFx;
 const shader=grading.makeShaderWithChildren(pack(grading,u),[child]);
 const surface=CK.MakeSurface(window.width,window.height)!;
 const paint=new CK.Paint();paint.setShader(shader);
 const canvas=surface.getCanvas();
 canvas.translate(-window.x,-window.y);
 canvas.drawRect(CK.XYWHRect(window.x,window.y,window.width,window.height),paint);
 const image=surface.makeImageSnapshot();
 const pixels=image.readPixels(0,0,{width:window.width,height:window.height,colorType:CK.ColorType.RGBA_8888,alphaType:CK.AlphaType.Unpremul,colorSpace:CK.ColorSpace.SRGB});
 image.delete();surface.delete();paint.delete();shader.delete();child.delete();if(child!==plain)plain.delete();
 assert.ok(pixels instanceof Uint8Array);
 return pixels;
}

/** Box-downsamples one channel by an integer factor. */
function downsample(pixels:Uint8Array,width:number,height:number,factor:number,channel=0){
 const output:number[]=[];
 for(let y=0;y<height/factor;y++)for(let x=0;x<width/factor;x++){
  let sum=0;
  for(let dy=0;dy<factor;dy++)for(let dx=0;dx<factor;dx++)sum+=pixels[((y*factor+dy)*width+x*factor+dx)*4+channel]!;
  output.push(sum/factor/factor);
 }
 return output;
}
const red=(pixels:Uint8Array)=>Array.from({length:pixels.length/4},(_,i)=>pixels[i*4]!);
const mean=(values:number[])=>values.reduce((a,b)=>a+b,0)/values.length;
function deviation(values:number[]){
 const average=mean(values);
 return Math.sqrt(mean(values.map(v=>(v-average)**2)));
}
function correlation(a:number[],b:number[]){
 const ma=mean(a),mb=mean(b);
 let ab=0,aa=0,bb=0;
 for(let i=0;i<a.length;i++){ab+=(a[i]!-ma)*(b[i]!-mb);aa+=(a[i]!-ma)**2;bb+=(b[i]!-mb)**2;}
 return ab/Math.sqrt(aa*bb);
}

test('exposure keeps the curve that saved edits were made with',()=>{
 const [r]=render({...freshEdit(),exposure:25},4,4);
 const expected=Math.round(.5*2**.5*255);
 assert.ok(Math.abs(r!-expected)<=3,`got ${r}, expected ${expected}`);
});

test('HSL colour bands leave neutral greys untouched',()=>{
 const hsl={...freshEdit().hsl,Rojo:[0,0,100] as [number,number,number]};
 const [grey]=render({...freshEdit(),hsl},4,4);
 assert.ok(Math.abs(grey!-128)<=2,`grey moved to ${grey}`);
 const [reddish]=render({...freshEdit(),hsl},4,4,{flat:[.8,.2,.2]});
 assert.ok(reddish!>210,`red band had no effect on red: ${reddish}`);
});

test('grain has the same structure in a 1080 px preview and a 4× export',()=>{
 const edit={...freshEdit(),grain:100};
 const small=red(render(edit,1440,1080,{},{x:400,y:300,width:48,height:48}));
 const large=downsample(render(edit,5760,4320,{},{x:1600,y:1200,width:192,height:192}),192,192,4);
 const spread=deviation(small);
 assert.ok(spread>3,`grain is barely visible: ${spread}`);
 assert.ok(correlation(small,large)>.6,`grain differs between sizes: ${correlation(small,large)}`);
 assert.deepEqual(render(edit,64,64),render(edit,64,64));
});

test('blur looks the same in a 1080 px preview and a 4× export',()=>{
 const edit={...freshEdit(),blur:100};
 const small=red(render(edit,1440,1080,{stripes:60},{x:400,y:300,width:40,height:24}));
 const large=downsample(render(edit,5760,4320,{stripes:60},{x:1600,y:1200,width:160,height:96}),160,96,4);
 const sharp=red(render(freshEdit(),1440,1080,{stripes:60},{x:400,y:300,width:40,height:24}));
 const difference=mean(small.map((v,i)=>Math.abs(v-large[i]!)));
 const blurAmount=mean(small.map((v,i)=>Math.abs(v-sharp[i]!)));
 assert.ok(blurAmount>20,`blur had no visible effect: ${blurAmount}`);
 assert.ok(difference<blurAmount/3,`preview and export blur differ by ${difference} (blur effect ${blurAmount})`);
});

test('the circular brush keeps a hard edge where the radial mask feathers',()=>{
 const masked=(type:'Radial'|'Pincel')=>{
  const edit:Edit={...freshEdit(),masks:[{...newMask('m',{kind:type,x:.5,y:.5,radius:.4}),exposure:30}]};
  // Sample along the horizontal centre line of a square output, 70% of the way to the edge of the mask.
  const pixels=render(edit,100,100,{},{x:78,y:50,width:1,height:1});
  return pixels[0]!;
 };
 assert.ok(masked('Pincel')>masked('Radial')+20,`brush ${masked('Pincel')} radial ${masked('Radial')}`);
});

const rgb=(pixels:Uint8Array,index=0)=>[pixels[index*4]!,pixels[index*4+1]!,pixels[index*4+2]!];
const skin=[.8,.62,.52];
const fullMakeup:Makeup={...applyMakeupLook(undefined,makeupLooks.find(look=>look.id==='noche')!),strength:100};

test('makeup tints the lips, the cheeks and the cheekbones and leaves the rest of the photo alone',()=>{
 const edit:Edit={...freshEdit(),makeup:fullMakeup};
 const at=(x:number,y:number,face:Face|null=frontalFace)=>rgb(render(edit,400,400,{flat:skin,face},{x:Math.round(x*400),y:Math.round(y*400),width:1,height:1}));
 const bare=at(.5,.64,null);
 const lips=at(.5,.64),cheek=at(.38,.52),corner=at(.03,.03),mouth=at(.5,.62),hollow=at(.33,.58),bridge=at(.5,.47);
 assert.ok(bare[0]!-bare[1]!<60,`plain skin is already red: ${bare.join()}`);
 assert.ok(lips[0]!-lips[1]!>90,`lipstick is missing: ${lips.join()}`);
 assert.ok(cheek[0]!-cheek[1]!>bare[0]!-bare[1]!+5,`blush is missing: ${cheek.join()}`);
 assert.ok(hollow[0]!<bare[0]!-8,`contour does not shade: ${hollow.join()}`);
 assert.ok(bridge[1]!>bare[1]!+4,`highlighter does not brighten: ${bridge.join()}`);
 // Eyes are at y .42 with a half height of .016, and brows at y .375.
 const lid=at(.4,.395),iris=at(.4,.42),lashLine=at(.4,.401),brow=at(.4,.375),underEye=at(.4,.45);
 const sum=(pixel:number[])=>pixel[0]!+pixel[1]!+pixel[2]!;
 assert.ok(sum(lid)<sum(bare)-25,`eyeshadow is missing: ${lid.join()}`);
 assert.ok(sum(lashLine)<sum(lid)-40,`eyeliner is missing: ${lashLine.join()} against ${lid.join()}`);
 assert.ok(sum(brow)<sum(bare)-60,`brows are not filled: ${brow.join()}`);
 assert.deepEqual(iris,rgb(render({...edit,makeup:{...fullMakeup,highlight:undefined,contour:undefined,blush:undefined}},400,400,{flat:skin,face:null},{x:160,y:168,width:1,height:1})),'the eye itself was painted');
 assert.ok(sum(underEye)>sum(lid)+20,`eye makeup reaches below the eye: ${underEye.join()}`);
 assert.deepEqual(corner,bare,'makeup leaked outside the face');
 assert.ok(mouth[0]!-mouth[1]!<lips[0]!-lips[1]!,`the open mouth was painted: ${mouth.join()}`);
 assert.deepEqual(at(.5,.64,null),rgb(render(freshEdit(),400,400,{flat:skin},{x:200,y:256,width:1,height:1})),'makeup without a face must be a no-op');
});

test('makeup lands on the same place in a preview and in a 4× export',()=>{
 const edit:Edit={...freshEdit(),makeup:fullMakeup};
 // Small windows keep the CPU renderer fast: half of the mouth, a cheek, and an eye with its brow, in a 4:3 photo.
 for(const [x,y] of [[280,282],[232,236],[232,172]] as const){
  const small=render(edit,640,480,{flat:skin,face:frontalFace},{x,y,width:48,height:32});
  const large=render(edit,2560,1920,{flat:skin,face:frontalFace},{x:x*4,y:y*4,width:192,height:128});
  const bare=render(freshEdit(),640,480,{flat:skin},{x,y,width:48,height:32});
  for(const channel of [0,1,2]){
   const pick=(pixels:Uint8Array)=>Array.from({length:pixels.length/4},(_,i)=>pixels[i*4+channel]!);
   const a=pick(small);
   const b=downsample(large,192,128,4,channel);
   const plain=pick(bare);
   const effect=mean(a.map((v,i)=>Math.abs(v-plain[i]!)));
   const difference=mean(a.map((v,i)=>Math.abs(v-b[i]!)));
   assert.ok(effect>2,`makeup is barely visible in channel ${channel} at ${x},${y}: ${effect}`);
   assert.ok(difference<effect/8,`preview and export differ by ${difference} in channel ${channel} at ${x},${y} (effect ${effect})`);
  }
 }
// Three 2560 px windows on the CPU renderer take about 2 s alone and went over bun's 5 s default when the
// machine was busy with other builds, so this test states its own limit.
},30_000);

test('the box that bounds makeup leaves no seam in the photo',()=>{
 const edit:Edit={...freshEdit(),makeup:fullMakeup};
 const [left,top,right,bottom]=makeupUniforms(fullMakeup,frontalFace,400,400,1)!.box!.map(value=>Math.round(value*400)) as [number,number,number,number];
 assert.ok(left>4&&top>4&&right<396&&bottom<396,`the box must lie inside the test photo: ${[left,top,right,bottom].join()}`);
 // Stripes make any change of sampling visible. Each window straddles one edge of the box.
 const windows:Window[]=[{x:left-4,y:top-4,width:8,height:bottom-top+8},{x:right-4,y:top-4,width:8,height:bottom-top+8},
  {x:left-4,y:top-4,width:right-left+8,height:8},{x:left-4,y:bottom-4,width:right-left+8,height:8}];
 for(const window of windows){
  const painted=render(edit,400,400,{stripes:57,face:frontalFace},window),bare=render(freshEdit(),400,400,{stripes:57},window);
  let worst=0;
  for(let i=0;i<painted.length;i++)worst=Math.max(worst,Math.abs(painted[i]!-bare[i]!));
  assert.ok(worst<=1,`makeup changes the photo by ${worst} levels at its box edge near ${window.x},${window.y}`);
 }
 // GPUs pick the photo's mip level from neighbouring pixels, and an exit before the others made the
 // pixels along the box read a coarse level. The CPU renderer cannot show that, so pin the structure.
 const main=makeupShaderSource.slice(makeupShaderSource.indexOf('half4 main('));
 assert.equal(main.match(/\breturn\b/g)?.length,1,'the makeup shader must reach a single return for every pixel');
});


// The macOS job supplies the native detector output. Elsewhere exercise the same rendering checks
// with the shared fixture, without requiring an Apple SDK.
test('Apple Vision makeup renders each control and look without iris coordinates',async()=>{
 const pathToResults=process.env.GRANEA_VISION_RESULTS;
 let face:Face=frontalFace;
 if(pathToResults){
  const results:unknown=await Bun.file(pathToResults).json();
  assert.ok(Array.isArray(results)&&results.length===2);
  const portrait=pickFace(results[0]);
  assert.ok(portrait,'Vision returned no usable portrait landmarks');
  assert.deepEqual(results[1],{faces:[]},'Vision detected a face in the landscape');
  face=portrait;
 }
 assert.equal(face.irises,undefined);
 // Render only the eyelid bounds so the CPU test can resolve small pupils at full resolution.
 const points=face.eyes.flat();
 const xs=points.filter((_,i)=>i%2===0).map(x=>x*800),ys=points.filter((_,i)=>i%2===1).map(y=>y*1000);
 const x=Math.floor(Math.min(...xs)),y=Math.floor(Math.min(...ys));
 const window={x,y,width:Math.ceil(Math.max(...xs))-x,height:Math.ceil(Math.max(...ys))-y};
 const draw=(eyes?:EyeEdit)=>render({...freshEdit(),eyes},800,1000,{stripes:-200,face},window);
 const plain=draw();
 for(const key of eyeTools){
  const pixels=draw({...neutralEyes,[key]:100});
  assert.ok(pixels.some((value,i)=>Math.abs(value-plain[i]!)>2),key+' missed the eyes');
 }
 const paint=(makeup?:Makeup)=>render({...freshEdit(),makeup},160,200,{flat:skin,face});
 const original=paint();
 for(const part of makeupParts){
  const pixels=paint(setMakeupPart(undefined,part,{color:makeupPalettes[part][0]!,amount:100}));
  assert.ok(pixels.some((value,i)=>Math.abs(value-original[i]!)>2),part+' made no visible change');
 }
 for(const look of makeupLooks){
  const pixels=paint(applyMakeupLook(undefined,look));
  assert.ok(pixels.some((value,i)=>Math.abs(value-original[i]!)>2),look.name+' made no visible change');
 }
},30_000);

test('eye masks protect pupils, lids, closed eyes and the whites around a coloured lens',()=>{
 const face:Face={...frontalFace,pupils:[[.406,.42],[.606,.42]]};
 const at=(x:number,y:number,eyes?:EyeEdit,target:Face|null=face)=>rgb(render({...freshEdit(),eyes},1000,1000,{flat:skin,face:target},{x,y,width:1,height:1}));
 const lens={...neutralEyes,color:lenses[3]!.color,lens:100};
 const bare=at(406,420);
 assert.deepEqual(at(406,420,lens),bare);
 assert.deepEqual(at(406,399,lens),bare);
 assert.deepEqual(at(377,420,lens),bare);
 assert.deepEqual(at(416,420,lens,null),bare);
 for(const x of [416,616])assert.ok(at(x,420,lens)[2]!>bare[2]!+20);
 const whites={...neutralEyes,whites:100};
 assert.deepEqual(at(416,420,whites),bare);
 assert.ok(at(377,420,whites)[2]!>bare[2]!+10);
 const closed=face.eyes[0].map((n,i)=>i%2?.42+(n-.42)*.1:n);
 assert.deepEqual(at(416,420,lens,{...face,eyes:[closed,face.eyes[1]]}),bare);
});

test('iris sharpening increases contrast and eye effects align between preview and 4x export',()=>{
 const face:Face={...frontalFace,irises:[.4,.6].map(x=>[x,.42,x+.016,.42,x,.436,x-.016,.42,x,.404]) as Face['irises']};
 const sample=(factor:number,eyes?:EyeEdit)=>{
  const width=44*factor,height=28*factor;
  const pixels=render({...freshEdit(),eyes},1000*factor,1000*factor,{face,stripes:-100},
   {x:378*factor,y:406*factor,width,height});
  return downsample(pixels,width,height,factor);
 };
 const plain=sample(1),sharp=sample(1,{...neutralEyes,sharpness:100});
 const contrast=(values:number[])=>mean(values.map(n=>Math.abs(n-128)));
 assert.ok(contrast(sharp)>contrast(plain)+.5);
 const eyes={...neutralEyes,lens:70,brightness:50,sharpness:80,whites:65,catchlight:90};
 const preview=sample(1,eyes),output=sample(4,eyes);
 const difference=mean(preview.map((n,i)=>Math.abs(n-output[i]!)));
 assert.ok(difference<4,'eye preview differs by '+difference);
});

test('inactive eye and detail tools do not multiply makeup samples or change pixels',()=>{
 for(const code of [singleSampleSource,cosmeticsSource])assert.equal(code.split('photo.eval(').length-1,1);
 const options={face:frontalFace,stripes:11};
 for(const makeup of [fullMakeup,{strength:100,lips:fullMakeup.lips}]){
  const edit={...freshEdit(),makeup};
  assert.equal(needsNeighbors(uniforms(edit,96,96,96,96)),false);
  assert.deepEqual(render(edit,96,96,options),render(edit,96,96,{...options,reference:true}));
 }
 for(const key of ['sharpness','blur','clarity']){
  assert.ok(needsNeighbors(uniforms({...freshEdit(),[key]:30},96,96,96,96)));
 }
});

test('camera fisheye maps matching sample centers identically at preview and export sizes',async()=>{
 for(const type of ['fisheye','round-lens','prism'] as const){
 const {spatialShaderSource,spatialUniforms}=await import('../src/render/spatial-effects');
 const lens=CK.RuntimeEffect.Make(spatialShaderSource(type))!;
 const layer={id:'lens',type,amount:65,intensity:100,enabled:true} as const;
 const sample=(scale:number)=>{
  const width=201*scale,height=151*scale;
  const input=source.makeShader([width,height,0,0,0,10]);
  const u=spatialUniforms(layer,width,height);
  const shader=lens.makeShaderWithChildren([...u.size,...u.parameters,...u.detailParameters],[input]);
  const surface=CK.MakeSurface(width,height)!;
  const paint=new CK.Paint();
  paint.setShader(shader);
  surface.getCanvas().drawRect(CK.XYWHRect(0,0,width,height),paint);
  const image=surface.makeImageSnapshot();
  const data=image.readPixels(0,0,{width,height,colorType:CK.ColorType.RGBA_8888,alphaType:CK.AlphaType.Unpremul,colorSpace:CK.ColorSpace.SRGB});
  assert.ok(data instanceof Uint8Array);
  const pixels=[5,23,52,73,100,126,154,180,195].map(x=>data[(Math.floor(height/2)*width+Math.floor((x+.5)*scale))*4]);
  image.delete();surface.delete();paint.delete();shader.delete();input.delete();
  return pixels;
 };
 const preview=sample(1);
 assert.ok(new Set(preview).size>1);
 assert.deepEqual(sample(3),preview);
 lens.delete();
 }
},30_000);

test('selective edits keep their position and feather at export resolution',()=>{
 const point={x:.25,y:.5,radius:.25,temperature:0,exposure:30,saturation:0,contrast:0};
 const edit={...freshEdit(),points:[point,{...point,x:.75,exposure:-30}]};
 const sample=(x:number,factor:number)=>render(edit,320*factor,240*factor,{},{
  x:x*factor,y:120*factor,width:factor,height:factor,
 })[0]!;
 assert.ok(sample(80,1)>160);
 assert.ok(sample(240,1)<110);
 assert.ok(Math.abs(sample(160,1)-128)<3);
 for(const x of [80,110,160,212,240])assert.ok(Math.abs(sample(x,1)-sample(x,4))<4);
});

test('organic grain and camera lights look the same in a preview and a 4× export',async()=>{
 const {renderPhoto,paint}=await import('./fixtures/photo-render');
 const photo=paint(8,6,()=>[128,128,128]);
 const strip=(type:EffectId,factor:number)=>{
  const window={x:300*factor,y:200*factor,width:40*factor,height:40*factor};
  const {data}=renderPhoto(photo,{layers:[{id:'a',type,amount:80,intensity:100,enabled:true}]},1440*factor,1080*factor,{window});
  return downsample(data,40*factor,40*factor,factor);
 };
 const small=strip('organic-grain',1),large=strip('organic-grain',4);
 const low=deviation(small),high=deviation(large);
 assert.ok(correlation(small,large)>.75,`grain differs between sizes: ${correlation(small,large)}`);
 assert.ok(high/low>.6&&high/low<1.2,`grain fades from ${low} to ${high}`);
 for(const kind of lightKinds){
  const a=strip(lightId(kind),1),b=strip(lightId(kind),4);
  assert.ok(a.every((value,i)=>Math.abs(value-b[i]!)<2),kind+' differs between sizes');
 }
},60_000);

test('preview and export sample the selected half of the source',()=>{
 for(const width of [64,512]){
  for(const x of [0,.5]){
   const pixels=render({...freshEdit(),cropFrame:{x,y:0,w:.5,h:.5}},width,width,{stripes:1});
   assert.equal(pixels[4*width/2],x===0?0:255);
  }
 }
});
