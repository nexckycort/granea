import {mkdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname,join,resolve} from 'node:path';
import CanvasKitInit from 'canvaskit-wasm';
import {freshEdit} from '../../src/editor/model';
import {shaderSource,uniforms} from '../../src/render/shader';
import {pointKinds,specializeLayerShader} from '../../src/layers/layer-shader';
import {layerUniforms,type EffectLayer} from '../../src/layers/layers';
import {photoExportPlan} from '../../src/export/export-plan';

const require=createRequire(import.meta.url);
const output=resolve(process.argv[2]??'granea-render-benchmark');
const ck=await CanvasKitInit({locateFile:file=>join(dirname(require.resolve('canvaskit-wasm')),file)});
const base=ck.RuntimeEffect.Make(shaderSource);
const fixture=ck.RuntimeEffect.Make(`
 uniform float2 size;
 half4 main(float2 p){
  float2 uv=p/size;
  float chess=mod(floor(uv.x*16.)+floor(uv.y*12.),2.);
  return half4(uv.x,uv.y,.2+.6*chess,1.);
 }
`);
if(!base||!fixture)throw new Error('Could not compile benchmark shaders.');

const edit=freshEdit();
const layers:EffectLayer[]=[
 {id:'contrast',type:'contrast',amount:15,intensity:100,enabled:true},
 {id:'temperature',type:'temperature',amount:20,intensity:100,enabled:true},
 {id:'grain',type:'grain',amount:12,intensity:100,enabled:true},
];
const layersEffect=ck.RuntimeEffect.Make(specializeLayerShader(pointKinds(layerUniforms(layers,1,1))));
if(!layersEffect)throw new Error("Could not compile benchmark layers.");
type Result={fullEditor:boolean;name:string;width:number;height:number;iterations:number;firstRenderMs:number|undefined;p95RenderMs:number|undefined;encodeMs:number;maxProcessRssKiB:number};
const results:Result[]=[];
const pack=(effect:typeof base,values:Record<string,number|number[]>)=>
 Array.from({length:effect.getUniformCount()},(_,index)=>values[effect.getUniformName(index)]).flat();

async function measure(name:string,width:number,height:number,iterations:number,fullEditor:boolean){
 const surface=ck.MakeSurface(width,height);
 if(!surface)throw new Error('Could not allocate '+name);
 const paint=new ck.Paint();
 const source=fixture!.makeShader([width,height]);
 const baseShader=fullEditor?base!.makeShaderWithChildren(pack(base!,uniforms(edit,width,height,width,height)),[source]):null;
 const timings:number[]=[];
 let encoded:Uint8Array|null=null;
 let encodeMs=0;
 try{
  for(let index=0;index<iterations;index++){
   const start=performance.now();
   const updated=layers.map((layer,layerIndex)=>layerIndex===0?{...layer,amount:layer.amount+index}:layer);
   const shader=baseShader?layersEffect!.makeShaderWithChildren(pack(layersEffect!,layerUniforms(updated,width,height)),[baseShader]):null;
   paint.setShader(shader??source);
   surface.getCanvas().drawRect(ck.XYWHRect(0,0,width,height),paint);
   surface.flush();
   timings.push(performance.now()-start);
   shader?.delete();
  }
  const image=surface.makeImageSnapshot();
  const start=performance.now();
  encoded=image.encodeToBytes(ck.ImageFormat.PNG);
  encodeMs=performance.now()-start;
  image.delete();
 }finally{
  paint.delete();baseShader?.delete();source.delete();surface.delete();
 }
 if(!encoded)throw new Error('Could not encode '+name);
 await writeFile(join(output,name+'.png'),encoded);
 const sorted=[...timings].sort((a,b)=>a-b);
 results.push({
  name,width,height,iterations,fullEditor,firstRenderMs:timings[0],p95RenderMs:sorted[Math.ceil(sorted.length*.95)-1],
  encodeMs,maxProcessRssKiB:process.resourceUsage().maxRSS,
 });
}

await mkdir(output,{recursive:true});
await measure('preview',320,240,6,true);
const twelve=photoExportPlan(4000,3000,edit,'Original');
await measure('12mp-original',twelve.width,twelve.height,1,false);
const fortyEight=photoExportPlan(8000,6000,edit,'4K');
await measure('48mp-source-4k-output',fortyEight.width,fortyEight.height,1,false);
const report={environment:'CanvasKit CPU, synthetic shader source; excludes photo decoding and device UI',results};
await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
base.delete();layersEffect.delete();fixture.delete();
