import {createRequire} from 'node:module';
import path from 'node:path';
import {expect,test} from 'bun:test';
import CanvasKitInit,{type Shader} from 'canvaskit-wasm';
import {freshEdit,type Edit} from '../src/editor/model';
import {photoMapper} from '../src/masks/mask-geometry';
import {foundArea,maskLimit,newArea,newMask,shapeKinds,type LocalMask,type MaskTone} from '../src/masks/mask-model';
import {packAreas,turnBack} from '../src/masks/mask-raster';
import {areaSize} from '../src/masks/mask-shader';
import {editShaderSource,editVariant,shaderSource,singleSampleSource,uniforms} from '../src/render/shader';

const require=createRequire(import.meta.url);
const CK=await CanvasKitInit({locateFile:file=>path.join(path.dirname(require.resolve('canvaskit-wasm')),file)});
const compile=(source:string)=>CK.RuntimeEffect.Make(source,error=>{throw new Error(error);})!;
/** Every place of the photo has its own color: red grows to the right and green downwards. */
const gradient=compile('uniform float2 size;half4 main(float2 p){float2 uv=p/size;return half4(uv.x,uv.y,.4+.3*uv.x*uv.y,1.);}');
const width=64,height=48;

function draw(source:string,values:Record<string,number[]>,areas:Shader[]=[],w=width,h=height){
 const effect=compile(source),photo=gradient.makeShader([w,h]);
 const packed=Array.from({length:effect.getUniformCount()},(_,i)=>{
  const value=values[effect.getUniformName(i)];
  if(!value)throw new Error('missing uniform '+effect.getUniformName(i));
  return value;
 }).flat();
 const surface=CK.MakeSurface(w,h)!,paint=new CK.Paint();
 paint.setShader(effect.makeShaderWithChildren(packed,[photo,...areas]));
 surface.getCanvas().drawPaint(paint);
 const image=surface.makeImageSnapshot();
 const pixels=image.readPixels(0,0,{width:w,height:h,colorType:CK.ColorType.RGBA_8888,alphaType:CK.AlphaType.Unpremul,colorSpace:CK.ColorSpace.SRGB});
 surface.delete();effect.delete();
 return [...pixels as Uint8Array];
}
const render=(edit:Edit,areas?:Shader[])=>{
 const values=uniforms(edit,width,height,width,height);
 return draw(editShaderSource(editVariant(values)),values,areas);
};

/** The single mask as released through library version 11. Never update this copy: saved edits were tuned with it. */
function releasedShader(detail:boolean){
 const curve=' c+=curve(luminance,curveLuma,lumaEnd)-luminance;\n';
 const source=detail?shaderSource:singleSampleSource;
 expect(source.split(curve)).toHaveLength(2);
 return 'uniform float4 maskA;uniform float4 maskB;'+source.replace(curve,curve+`
 if(maskA.x>.5){
  float d=length((uv-maskA.yz)*float2(size.x/size.y,1.));
  float m=1.-smoothstep(maskA.w*(maskA.x>2.5?.92:.45),maskA.w,d);
  if(maskA.x>1.5 && maskA.x<2.5)m=1.-smoothstep(maskA.z-maskA.w,maskA.z+maskA.w,uv.y);
  if(maskB.w>.5)m=1.-m;
  float3 mc=c*pow(2.,maskB.x);
  mc=(mc-.5)*(1.+maskB.y)+.5;mc=sat(mc,1.+maskB.z);
  c=mix(c,mc,m);
 }`);
}

test('a migrated mask renders the same pixels as before, in both shader variants',()=>{
 const framings:Partial<Edit>[]=[{},{contrast:20,sharpness:40,clarity:30,grain:25,vignette:30,rotation:90,crop:'1:1'}];
 for(const framing of framings)for(const kind of shapeKinds)for(const invert of [false,true]){
  const edit={...freshEdit(),...framing};
  const mask={...newMask('mask-1',{kind,x:.4,y:.55,radius:.3}),exposure:45,contrast:-20,saturation:35,invert};
  const old={...uniforms(edit,width,height,width,height),maskA:[shapeKinds.indexOf(kind)+1,.4,.55,.3],maskB:[.9,-.2,.35,invert?1:0]};
  const expected=draw(releasedShader(!!framing.sharpness),old);
  expect(render({...edit,masks:[mask]})).toEqual(expected);
  expect(render(edit)).not.toEqual(expected);
 }
});

/** The whole frame is inside this mask. */
const everywhere=(tones:Partial<MaskTone>,id='all'):LocalMask=>({...newMask(id,{kind:'Degradado',x:.5,y:3,radius:.2}),...tones});
test('highlights, shadows and temperature match the global controls',()=>{
 const furthest=(a:number[],b:number[])=>a.reduce((most,value,i)=>Math.max(most,Math.abs(value-b[i])),0);
 for(const tones of [{highlights:70},{shadows:-60},{temperature:50},{highlights:-40,shadows:30,temperature:-35}]){
  const masked=render({...freshEdit(),masks:[everywhere(tones)]}),global=render({...freshEdit(),...tones});
  expect(furthest(masked,global)).toBeLessThanOrEqual(1);
  expect(furthest(masked,render(freshEdit()))).toBeGreaterThan(8);
 }
});

test('masks apply in order and disabled ones leave no trace',()=>{
 const light=everywhere({exposure:60},'light'),flat=everywhere({contrast:-80},'flat');
 expect(render({...freshEdit(),masks:[light,flat]})).not.toEqual(render({...freshEdit(),masks:[flat,light]}));
 const off={...light,enabled:false};
 expect(render({...freshEdit(),masks:[off,flat]})).toEqual(render({...freshEdit(),masks:[flat]}));
 expect(editVariant(uniforms({...freshEdit(),masks:[off]},width,height,width,height)).masks).toBe('none');
});

test('masks never sample the photo again, and only edits that have them pay for them',()=>{
 const reads=(source:string)=>source.split('photo.eval(').length;
 for(const [masks,kind] of [[undefined,'none'],[[newMask('r',newArea('Radial'))],'shapes'],[[newMask('p',newArea('Pintada'))],'areas']] as const){
  for(const sharpness of [0,50]){
   const variant=editVariant(uniforms({...freshEdit(),sharpness,masks:masks&&[...masks]},width,height,width,height));
   const source=editShaderSource(variant);
   expect(variant).toEqual({neighbors:sharpness>0,masks:kind});
   expect(reads(source)).toBe(reads(sharpness?shaderSource:singleSampleSource));
   expect(source.includes('maskShape')).toBe(kind!=='none');
   expect(source.includes('maskAreas')).toBe(kind==='areas');
   compile(source).delete();
  }
 }
});

test('each of six areas reads its own channel and tile',()=>{
 const size=areaSize(width,height);
 // Area number i covers one sixth of the photo.
 const strips=Array.from({length:maskLimit},(_,i)=>({...size,data:Uint8Array.from({length:size.width*size.height},(_,at)=>{
  const x=(at%size.width+.5)/size.width*maskLimit;
  return x>=i&&x<i+1?255:0;
 })}));
 const packed=packAreas(strips,size.width,size.height);
 const image=CK.MakeImage({width:packed.width,height:packed.height,colorType:CK.ColorType.RGBA_8888,alphaType:CK.AlphaType.Opaque,colorSpace:CK.ColorSpace.SRGB},packed.pixels,packed.width*4)!;
 const shader=image.makeShaderOptions(CK.TileMode.Clamp,CK.TileMode.Clamp,CK.FilterMode.Linear,CK.MipmapMode.None);
 const plain=render(freshEdit());
 for(let lit=0;lit<maskLimit;lit++){
  const masks=strips.map((_,i)=>({...newMask('m'+i,foundArea('Sujeto','file')),exposure:i===lit?80:0}));
  const pixels=render({...freshEdit(),masks},[shader]);
  for(let strip=0;strip<maskLimit;strip++){
   const at=(24*width+Math.floor((strip+.5)/maskLimit*width))*4+1;
   expect(pixels[at]>plain[at]+20).toBe(strip===lit);
  }
 }
});

test('strokes land where the shader shows that place of the photo',()=>{
 const framings:Partial<Edit>[]=[{},{crop:'1:1'},{rotation:90},{rotation:180,flip:true},{rotation:270,crop:'16:9'},{straighten:12},{perspective:35,flip:true,straighten:-7,crop:'4:5'}];
 for(const framing of framings){
  const values=uniforms({...freshEdit(),...framing},width,height,width,height),map=photoMapper(values);
  const pixels=draw(singleSampleSource,values);
  for(let y=0;y<height;y+=5)for(let x=0;x<width;x+=5){
   const place=map((x+.5)/width,(y+.5)/height);
   place.forEach((value,channel)=>{
    const shown=pixels[(y*width+x)*4+channel];
    if(value>0&&value<1)expect(Math.abs(shown-value*255)).toBeLessThanOrEqual(1.5);
   });
  }
 }
});

test('an area found on a turned photo returns to the photo as stored',()=>{
 const stored=areaSize(400,300);
 const inCorner=(u:number,v:number)=>u<.3&&v<.4;
 for(const rotation of [0,90,180,270]){
  const turned=rotation%180?{width:stored.height,height:stored.width}:stored;
  const map=photoMapper(uniforms({...freshEdit(),rotation},turned.width,turned.height,400,300));
  const seen={...turned,data:Uint8Array.from({length:turned.width*turned.height},(_,i)=>
   inCorner(...map((i%turned.width+.5)/turned.width,(Math.floor(i/turned.width)+.5)/turned.height))?255:0)};
  const back=turnBack(seen,stored,map);
  const wrong=back.data.reduce((count,value,i)=>count+Number(value!==(inCorner((i%stored.width+.5)/stored.width,(Math.floor(i/stored.width)+.5)/stored.height)?255:0)),0);
  expect(wrong).toBe(0);
 }
});
