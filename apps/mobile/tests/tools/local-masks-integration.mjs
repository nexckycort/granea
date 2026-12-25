// Runs the real renderer over CanvasKit with files in memory. The preview stages at screen size and the tiled export
// at full size have to place, soften and combine the same masks, whatever the framing of the photo.
import {mock} from 'bun:test';
import assert from 'node:assert/strict';
import {Skia,skiaModule} from '../fixtures/skia.mjs';

const files=new Map();
class File{
 constructor(...parts){this.uri=parts.map(part=>part.uri??part).join('/');}
 get exists(){return files.has(this.uri);}
 async bytes(){return files.get(this.uri);}
 async write(bytes){files.set(this.uri,bytes);}
 delete(){files.delete(this.uri);}
}
class Directory{constructor(...parts){this.uri=parts.map(part=>part.uri??part).join('/');}create(){}}
mock.module('expo',()=>({requireOptionalNativeModule:()=>null}));
mock.module('expo-file-system',()=>({File,Directory,Paths:{document:{uri:'file:///docs'},cache:{uri:'file:///cache'}}}));
mock.module('@shopify/react-native-skia',()=>skiaModule);
mock.module('react-native',()=>({AppState:{addEventListener(){}},PixelRatio:{get:()=>1},ActivityIndicator:'',Image:'',View:''}));
for(const [path,exports] of Object.entries({
 '../../src/components/ui/ui':{Txt:''},'../../src/i18n/language-provider':{useTranslation:()=>key=>key},
 '../../src/signature/signature-ui':{SignedPreview:''},'../../src/stamp/photo-stamp-render':{PhotoStampRender:'',preparePhotoStamp(){}},
}))mock.module(path,()=>exports);
// CanvasKit cannot read into an existing buffer. Small tiles put seams in a photo that is quick to render.
const plan=await import('../../src/export/export-plan');
mock.module('../../src/export/export-plan',()=>({...plan,
 *exportTiles(w,h){for(let y=0;y<h;y+=160)for(let x=0;x<w;x+=160)yield {x,y,width:Math.min(160,w-x),height:Math.min(160,h-y)};},
 readTile(canvas,rgba,size,tile){plan.copyTile(rgba,size.width,tile,canvas.readPixels(0,0,{...size,width:tile.width,height:tile.height}));return true;},
}));

const {withRenderedImage}=await import('../../src/render/engine');
const {photoStages}=await import('../../src/render/compose');
const {cropSize,freshEdit}=await import('../../src/editor/model');
const {foundArea,newArea,newMask}=await import('../../src/masks/mask-model');
const {saveArea}=await import('../../src/masks/mask-files');
const {loadMaskTexture}=await import('../../src/masks/mask-texture');
const {areaSize}=await import('../../src/masks/mask-shader');
const {signedDistance}=await import('../../src/cutout/mask-math');

const width=360,height=270,info=(w,h)=>({width:w,height:h,colorType:skiaModule.ColorType.RGBA_8888,alphaType:skiaModule.AlphaType.Unpremul});
/** Dark photo with a bright rectangle off centre, which is the subject. */
const subject=(u,v)=>u>.3&&u<.55&&v>.2&&v<.7;
function picture(w,h){
 const pixels=new Uint8Array(w*h*4);
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4)pixels.set(subject((x+.5)/w,(y+.5)/h)?[150,130,110,255]:[70,80,90,255],i);
 return Skia.Image.MakeImage({...info(w,h),alphaType:skiaModule.AlphaType.Opaque},Skia.Data.fromBytes(pixels),w*4);
}
const original=picture(width,height),preview=picture(180,135);
files.set('file:///docs/a.png',original.encodeToBytes(skiaModule.ImageFormat.PNG,100));
const grid=areaSize(width,height);
const raster=await saveArea({...grid,data:signedDistance(Uint8Array.from({length:grid.width*grid.height},(_,i)=>
 Number(subject((i%grid.width+.5)/grid.width,(Math.floor(i/grid.width)+.5)/grid.height))),grid.width)});
assert.match(raster,/^file:\/\/\/docs\/granea-photos\/masks\/[\w-]+\.png$/);
assert.ok(files.get(raster).length<100_000,'an area takes '+files.get(raster).length+' bytes');

const photo=edit=>({id:'a',uri:'file:///docs/a.png',preview:'',name:'a',width,height,created:0,favorite:false,edit,history:[]});
const read=image=>({width:image.width(),height:image.height(),pixels:image.readPixels(0,0,info(image.width(),image.height()))});
const exported=edit=>withRenderedImage(photo(edit),width,read);
/** The same calls as `useStagedPicture`, stage by stage. */
async function previewed(edit,maskOverlay,areas){
 const {w,h}=cropSize(width,height,edit),scale=120/Math.max(w,h);
 const texture=areas===undefined?await loadMaskTexture(edit.masks,width,height):areas;
 const {stages}=photoStages({image:preview,areas:texture,edit,width:Math.round(w*scale),height:Math.round(h*scale),sourceW:width,sourceH:height,preview:{maskOverlay}});
 const finished=[];
 for(const stage of stages){
  const surface=Skia.Surface.Make(stage.width,stage.height),paint=Skia.Paint();
  paint.setShader(stage.build(resource=>resource,at=>finished[at]));
  surface.getCanvas().drawRect(Skia.XYWHRect(0,0,stage.width,stage.height),paint);
  finished.push(surface.makeImageSnapshot());
 }
 return {...read(finished.at(-1)),stages:stages.length};
}
const pixel=({width:w,height:h,pixels},u,v)=>{
 const at=(Math.min(h-1,Math.floor(v*h))*w+Math.min(w-1,Math.floor(u*w)))*4;
 return [...pixels.subarray(at,at+3)];
};
const places=[];
for(let v=.01;v<1;v+=.02)for(let u=.01;u<1;u+=.02)places.push([u,v]);
/** Mean difference between two renders of the same size. */
const compare=(a,b)=>places.reduce((sum,[u,v])=>sum+Math.max(...pixel(a,u,v).map((value,i)=>Math.abs(value-pixel(b,u,v)[i]))),0)/places.length;
/** Share of places whose color is not in the preview within one of its pixels, which is as far as an edge may move. */
function misplaced(small,large){
 return places.filter(([u,v])=>{
  const near=[];
  for(const x of [-1,0,1])for(const y of [-1,0,1])
   near.push(pixel(small,Math.max(0,Math.min(.999,u+x/small.width)),Math.max(0,Math.min(.999,v+y/small.height))));
  return pixel(large,u,v).some((value,i)=>value<Math.min(...near.map(color=>color[i]))-4||value>Math.max(...near.map(color=>color[i]))+4);
 }).length/places.length;
}
const found=(kind,patch={})=>({...newMask(kind,foundArea(kind,raster)),...patch});
const painted={...newMask('p',{...newArea('Pintada'),strokes:[{path:[.7,.2,.9,.8],size:.08,add:true},{path:[.8,.5],size:.05,add:false}]}),exposure:40};
const masks=[
 found('Sujeto',{exposure:45,temperature:40}),found('Fondo',{shadows:-60,saturation:-50}),painted,
 {...newMask('r',{kind:'Radial',x:.4,y:.6,radius:.3}),contrast:30},{...newMask('d',{kind:'Degradado',x:.5,y:.4,radius:.2}),highlights:60,invert:true},
 {...found('Sujeto',{exposure:-20}),id:'soft',area:{...foundArea('Sujeto',raster),soft:5,shift:2}},
];

const framings={
 plain:{},cropped:{crop:'1:1'},turned:{rotation:90,crop:'4:5'},tilted:{straighten:9,perspective:20,flip:true},
 spatial:{layers:[{id:'b',type:'bloom',amount:20,intensity:60,enabled:true}]},
 sharpened:{sharpness:40,crop:'3:2',rotation:180},
};
for(const [name,framing] of Object.entries(framings)){
 const edit={...freshEdit(),...framing};
 const small=await previewed({...edit,masks}),large=await exported({...edit,masks});
 assert.ok(compare(large,await exported(edit))>8,name+' masks have no visible effect');
 const off=misplaced(small,large);
 if(process.env.VERBOSE)console.log(name,off);
 assert.ok(off<.004,`${name}: ${off} of the preview does not match the export`);
 assert.equal(small.stages,(await previewed(edit)).stages,name+' masks must not add stages');
}

// The export is joined from six tiles, and the mask keeps its place in each of them.
const lifted=await exported({...freshEdit(),masks:[found('Sujeto',{exposure:50})]}),plain=await exported(freshEdit());
for(let v=.025;v<1;v+=.05)for(let u=.025;u<1;u+=.05){
 const change=pixel(lifted,u,v)[0]-pixel(plain,u,v)[0];
 assert.ok(subject(u,v)?change>40:Math.abs(change)<=1,`${u.toFixed(2)},${v.toFixed(2)} changed by ${change}`);
}
// The background is exactly the rest of the photo.
const rest=await exported({...freshEdit(),masks:[found('Fondo',{exposure:50})]});
assert.ok(pixel(rest,.42,.45)[0]===pixel(plain,.42,.45)[0]&&pixel(rest,.1,.1)[0]>pixel(plain,.1,.1)[0]+20);
const inverted=await exported({...freshEdit(),masks:[found('Sujeto',{exposure:50,invert:true})]});
assert.ok(compare(rest,inverted)<1);

// Disabled masks and their files play no part, not even in an export whose file is gone.
const off={...found('Cielo',{exposure:90,enabled:false}),area:foundArea('Cielo','file:///docs/granea-photos/masks/gone.png')};
assert.deepEqual((await exported({...freshEdit(),masks:[off]})).pixels,plain.pixels);
await assert.rejects(exported({...freshEdit(),masks:[{...off,enabled:true}]}),/Falta el archivo de una máscara/);
// A preview shows what it has while an area loads.
const loading=await previewed({...freshEdit(),masks:[found('Sujeto',{exposure:50})]},undefined,null);
assert.deepEqual(loading.pixels,(await previewed(freshEdit())).pixels);

// The tint marks the area of one mask in the preview only, even before the mask changes anything.
const tinted=await previewed({...freshEdit(),masks:[found('Sujeto'),found('Fondo')]},'Sujeto'),bare=await previewed(freshEdit());
assert.ok(pixel(tinted,.42,.45)[0]>pixel(bare,.42,.45)[0]+15&&pixel(tinted,.42,.45)[2]<pixel(bare,.42,.45)[2]-15);
assert.deepEqual(pixel(tinted,.1,.1),pixel(bare,.1,.1));

// A slider keeps the same texture, so a drag uploads nothing.
const texture=await loadMaskTexture(masks,width,height);
assert.equal(await loadMaskTexture(masks.map(mask=>({...mask,exposure:mask.exposure+1,area:'soft' in mask.area?{...mask.area,soft:3}:mask.area})),width,height),texture);
assert.notEqual(await loadMaskTexture(masks.slice(1),width,height),texture);
