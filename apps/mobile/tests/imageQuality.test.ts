import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import path from 'node:path';
import {test} from 'bun:test';
import CanvasKitInit from 'canvaskit-wasm';
import {freshEdit,type Edit} from '../src/model.ts';
import {shaderSource,uniforms} from '../src/shader.ts';

const require=createRequire(import.meta.url);
const CK=await CanvasKitInit({locateFile:file=>path.join(path.dirname(require.resolve('canvaskit-wasm')),file)});
const fx=CK.RuntimeEffect.Make(shaderSource)!;
// Sources are procedural and defined in normalized coordinates, like a photo scaled to the output.
const source=CK.RuntimeEffect.Make(`
uniform float2 size;
uniform float3 fill;
uniform float stripes;
half4 main(float2 p){
 float2 uv=p/size;
 if(stripes>0.)return half4(float3(step(.5,fract(uv.x*stripes))),1.);
 return half4(fill,1.);
}`)!;

type Window={x:number;y:number;width:number;height:number};
/**
 * Renders the edit for an output of the given size and returns RGBA bytes. A window renders only part
 * of a large output, which keeps CPU tests of 12 MP-scale behaviour fast.
 */
function render(edit:Edit,width:number,height:number,options:{flat?:number[];stripes?:number}={},window:Window={x:0,y:0,width,height}){
 const child=source.makeShader([width,height,...(options.flat??[.5,.5,.5]),options.stripes??0]);
 const u=uniforms(edit,width,height,width,height);
 const shader=fx.makeShaderWithChildren(Array.from({length:fx.getUniformCount()},(_,i)=>u[fx.getUniformName(i)]).flat(),[child]);
 const surface=CK.MakeSurface(window.width,window.height)!;
 const paint=new CK.Paint();paint.setShader(shader);
 const canvas=surface.getCanvas();
 canvas.translate(-window.x,-window.y);
 canvas.drawRect(CK.XYWHRect(window.x,window.y,window.width,window.height),paint);
 const image=surface.makeImageSnapshot();
 const pixels=image.readPixels(0,0,{width:window.width,height:window.height,colorType:CK.ColorType.RGBA_8888,alphaType:CK.AlphaType.Unpremul,colorSpace:CK.ColorSpace.SRGB});
 image.delete();surface.delete();paint.delete();shader.delete();child.delete();
 assert.ok(pixels instanceof Uint8Array);
 return pixels;
}

/** Box-downsamples the red channel by an integer factor. */
function downsample(pixels:Uint8Array,width:number,height:number,factor:number){
 const output:number[]=[];
 for(let y=0;y<height/factor;y++)for(let x=0;x<width/factor;x++){
  let sum=0;
  for(let dy=0;dy<factor;dy++)for(let dx=0;dx<factor;dx++)sum+=pixels[((y*factor+dy)*width+x*factor+dx)*4]!;
  output.push(sum/factor/factor);
 }
 return output;
}
const red=(pixels:Uint8Array)=>Array.from({length:pixels.length/4},(_,i)=>pixels[i*4]!);
const mean=(values:number[])=>values.reduce((a,b)=>a+b,0)/values.length;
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
 const spread=Math.sqrt(mean(small.map(v=>(v-mean(small))**2)));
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
  const edit:Edit={...freshEdit(),mask:{type,x:.5,y:.5,radius:.4,exposure:30,contrast:0,saturation:0,invert:false}};
  // Sample along the horizontal centre line of a square output, 70% of the way to the edge of the mask.
  const pixels=render(edit,100,100,{},{x:78,y:50,width:1,height:1});
  return pixels[0]!;
 };
 assert.ok(masked('Pincel')>masked('Radial')+20,`brush ${masked('Pincel')} radial ${masked('Radial')}`);
});
