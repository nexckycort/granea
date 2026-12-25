import assert from 'node:assert/strict';
import {expect,setDefaultTimeout,test} from 'bun:test';
import {paint,renderPhoto} from './fixtures/photo-render';
import {Skia,pixels} from './fixtures/retouch-skia';
import {cameraEdit,captureFormats,isCaptureFormat,makeNegative} from '../src/camera/analog-camera';
import {cropChoices,formatLabel,formatSteps} from '../src/camera/capture-format';
import {frameView} from '../src/camera/frame-view';
import {addStep,cropSize,freshEdit,type Photo} from '../src/editor/model';
import {photoExportPlan} from '../src/export/export-plan';
import {gainMapEdit} from '../src/export/gain-map-edit';
import {edgeText,writeText} from '../src/frames/edge-font';
import {printItems,printStrokes} from '../src/frames/edge-print';
import {addBelowFilm,filmKinds,filmLayout,filmShare,films,gates,perforation,perforationsPerFrame,photoArea,photoShare,sameFilm,withoutFilm,type FilmKind} from '../src/frames/film-geometry';
import {specializeLayerShader} from '../src/layers/layer-shader';
import {layerPasses,layerUniforms,pointEffects,type EffectLayer} from '../src/layers/layers';
import {blank,decodeLibrary,encodeLibrary,libraryVersion} from '../src/library/library-codec';
import {signatureBox} from '../src/signature/signature';

// Software rendering is slow on a busy machine.
setDefaultTimeout(60_000);

const film=(type:FilmKind,extra:Partial<EffectLayer>={}):EffectLayer=>({id:type,type,amount:12,intensity:100,enabled:true,label:'Campo 35',...extra});
const blue=(width:number,height:number)=>paint(width,height,()=>[20,60,200]);
const at=(data:Uint8Array,width:number,x:number,y:number)=>[...data.subarray((y*width+x)*4,(y*width+x)*4+3)];
const filmWidth=films['film-135'].width;
const isHole=([r=0,g=0,b=0]:number[])=>r>225&&g>225&&b>215;
const isFilm=([r=0,g=0,b=0]:number[])=>r<30&&g<30&&b<30;
const isPhoto=([r=0,,b=0]:number[])=>r<40&&b>180;
const mean=(values:number[])=>values.reduce((a,b)=>a+b,0)/values.length;

test('film has its real proportions',()=>{
 const strip=filmLayout('film-135',3600,2400);
 expect(strip.width).toBeCloseTo(34.975,6);
 expect(strip.image.along).toBeCloseTo(36,6);
 expect(strip.image.across).toBeCloseTo(24,6);
 expect(filmLayout('film-135',6500,2400).image.along).toBeCloseTo(65,6);
 expect([perforationsPerFrame(36),perforationsPerFrame(65)]).toEqual([8,14]);
 // Both rows of holes, their margins and the photo fit across the film.
 const holes=2*(perforation.margin+perforation.across);
 expect(films['film-135'].width-holes).toBeCloseTo(25.367,3);
 expect(films['film-135'].width-holes).toBeGreaterThan(24);
 for(const {film:type,along,across} of Object.values(gates)){
  const {image}=filmLayout(type,along,across);
  expect(image.along).toBeCloseTo(along,1);
  expect(image.across).toBeCloseTo(across,1);
 }
 // A 6×4.5 camera held level runs the film from top to bottom, unlike the other shapes.
 expect([[4,3],[3,4],[67,56],[3,2],[2,3],[1,1]].map(([w,h])=>filmLayout('film-120',w!,h!).turned)).toEqual([true,false,false,false,true,false]);
});

test('the released frames keep their numbers and their programs',()=>{
 const ids=['film-frame','instant-frame','frame-35','frame-120','frame-slide','frame-ccd'];
 const numbers=ids.map(id=>pointEffects.findIndex(effect=>effect.id===id)+1);
 expect(numbers).toEqual([21,22,34,35,36,37]);
 expect(Bun.hash(specializeLayerShader(numbers).replace(/\s+/g,' ')).toString(16)).toBe('3809d902465704b7');
 for(const kind of filmKinds)expect(pointEffects.findIndex(effect=>effect.id===kind)).toBeGreaterThan(43);
});

test('no part of the photo is covered, in any film and orientation',()=>{
 const scene=(width:number,height:number)=>paint(width,height,(u,v)=>[u*255,v*255,128]);
 for(const type of filmKinds)for(const [w,h] of [[180,120],[120,180]] as const){
  const {data}=renderPhoto(scene(w,h),{layers:[film(type)]},w,h);
  const area=photoArea(photoShare(type),w,h);
  for(const [u,v] of [[.03,.03],[.97,.03],[.5,.5],[.03,.97],[.97,.97]] as const){
   const x=Math.floor(area.x+u*area.width),y=Math.floor(area.y+v*area.height);
   const expected=[(x+.5-area.x)/area.width*255,(y+.5-area.y)/area.height*255];
   const [r=0,g=0,b=0]=at(data,w,x,y);
   assert.ok(Math.abs(r-expected[0]!)<5&&Math.abs(g-expected[1]!)<5&&Math.abs(b-128)<3,`${type} ${w}x${h} at ${u},${v}: ${[r,g,b].join()} for ${expected.join()}`);
  }
 }
});

test('perforations sit on both edges of a strip that turns with the photo',()=>{
 const layers=[film('film-135',{label:''})],[w,h]=[525,350];
 const level=renderPhoto(blue(w,h),{layers},w,h).data,upright=renderPhoto(blue(h,w),{layers},h,w).data;
 const mm=h/filmWidth;
 const row=Math.round((perforation.margin+perforation.across/2)*mm);
 for(const y of [row,h-1-row]){
  // The middle of the frame falls between two holes.
  expect(isFilm(at(level,w,Math.floor(w/2),y))).toBe(true);
  for(let step=-4;step<4;step++)expect(isHole(at(level,w,Math.floor(w/2+(step+.5)*perforation.pitch*mm),y))).toBe(true);
 }
 expect(isPhoto(at(level,w,262,175))).toBe(true);
 // The number line is not symmetrical, so this also shows that the turn is not a mirror.
 let worst=0;
 for(let y=0;y<h;y+=3)for(let x=0;x<w;x+=3)for(const c of [0,1,2])worst=Math.max(worst,Math.abs(at(level,w,x,y)[c]!-at(upright,h,h-1-y,x)[c]!));
 expect(worst).toBeLessThan(8);
});

test('edges are soft and corners round',()=>{
 const {data}=renderPhoto(blue(900,600),{layers:[film('film-135')]},900,600,{window:{x:405,y:30,width:90,height:60}});
 const reds=new Set(Array.from({length:data.length/4},(_,i)=>data[i*4]!));
 assert.ok([...reds].some(value=>value>60&&value<200),'the holes have hard steps');
 // A sheet shows the light table outside its corners and through its notches, near the right end of the top edge.
 const sheet=renderPhoto(blue(400,500),{layers:[film('film-4x5')]},400,500).data;
 expect(isHole(at(sheet,400,0,0))&&isHole(at(sheet,400,399,499))).toBe(true);
 expect(isHole(at(sheet,400,400-32,2))).toBe(true);
 expect(isFilm(at(sheet,400,32,2))&&isFilm(at(sheet,400,400-32,497))).toBe(true);
});

test('a 4× export matches the preview, with holes and text',()=>{
 for(const [type,w,h,x,y] of [['film-135',600,400,24,0],['film-135',400,600,360,220],['film-120',480,480,180,0],['film-4x5',480,600,392,0]] as const){
  const layers=[film(type)],width=Math.min(160,w-x),height=40;
  const small=renderPhoto(blue(w,h),{layers},w,h,{window:{x,y,width,height}}).data;
  const large=renderPhoto(blue(w,h),{layers},w*4,h*4,{window:{x:x*4,y:y*4,width:width*4,height:height*4}}).data;
  const differences:number[]=[],reds:number[]=[];
  for(let row=0;row<height;row++)for(let column=0;column<width;column++){
   let sum=0;
   for(let dy=0;dy<4;dy++)for(let dx=0;dx<4;dx++)sum+=large[((row*4+dy)*width*4+column*4+dx)*4]!;
   const red=small[(row*width+column)*4]!;
   reds.push(red);
   differences.push(Math.abs(sum/16-red));
  }
  assert.ok(Math.max(...reds)-Math.min(...reds)>100,`nothing is drawn at ${type} ${x},${y}`);
  assert.ok(mean(differences)<2,`${type} differs by ${mean(differences)}`);
  // Strokes are thinner than two pixels of the preview, so a few of their ends round differently.
  assert.ok(differences.filter(value=>value>48).length<differences.length*.005,`${type} has details that differ`);
 }
});

test('export tiles join without a seam',()=>{
 const layers=[film('film-135')],photo=paint(300,200,(u,v)=>[u*255,v*255,90]);
 const draw=(window:{x:number;y:number;width:number;height:number})=>renderPhoto(photo,{layers},3000,2000,{window}).data;
 // The first crosses the text and a hole, the second the edge of the photo.
 for(const [x,y] of [[1400,40],[440,900]] as const){
  const whole=draw({x,y,width:160,height:120});
  for(const [left,top] of [[0,0],[70,0],[0,50],[70,50]] as const){
   const width=left?90:70,height=top?70:50,tile=draw({x:x+left,y:y+top,width,height});
   for(let row=0;row<height;row++){
    const start=((row+top)*160+left)*4;
    assert.deepEqual(tile.subarray(row*width*4,(row+1)*width*4),whole.subarray(start,start+width*4));
   }
  }
 }
});

test('film works over spatial effects, and effects below it see only the photo',()=>{
 const vignette:EffectLayer={id:'v',type:'vignette',amount:100,intensity:100,enabled:true},blur:EffectLayer={id:'b',type:'gaussian-blur',amount:10,intensity:100,enabled:true};
 const image=()=>paint(150,100,()=>[200,200,200]);
 const bare=renderPhoto(image(),{layers:[vignette]},150,100).data;
 const framed=renderPhoto(image(),{layers:[vignette,blur,film('film-135')]},300,200);
 expect(framed.stages).toBe(2);
 const area=photoArea(photoShare('film-135'),300,200);
 for(const [u,v] of [[.05,.05],[.5,.5],[.9,.8]] as const){
  const shown=at(framed.data,300,Math.floor(area.x+u*area.width),Math.floor(area.y+v*area.height))[0]!;
  expect(Math.abs(shown-at(bare,150,Math.floor(u*150),Math.floor(v*100))[0]!)).toBeLessThan(6);
 }
 expect(layerPasses([vignette,film('film-135'),vignette],30,20).map(pass=>pass.kind==='point'&&!!pass.print)).toEqual([true,false]);
});

test('the viewfinder puts the film where the saved photo has it',()=>{
 const layers=[film('film-135',{label:''})],aspect=2/3;
 // An uncropped sensor frame, sideways as most phones deliver it, and mirrored in the front camera.
 for(const [degrees,mirrored] of [[0,false],[90,false],[270,true]] as const){
  const [width,height]=degrees?[240,180]:[180,240];
  const view=frameView(width,height,degrees,mirrored,aspect),values=layerUniforms(layers,view.width,view.height);
  const kinds=[pointEffects.findIndex(effect=>effect.id==='film-135')+1];
  const surface=Skia.Surface.Make(width,height)!,brush=Skia.Paint();
  const effect=Skia.RuntimeEffect.Make(specializeLayerShader(kinds,true))!;
  brush.setShader(effect.makeShaderWithChildren([...values.operations,view.width,view.height,width,height,...view.axes],[blue(width,height).makeShaderOptions(0,0,0,0)]));
  surface.getCanvas().drawRect(Skia.XYWHRect(0,0,width,height),brush);
  surface.flush();
  const live=pixels(surface.makeImageSnapshot());
  const w=Math.round(view.width),h=Math.round(view.height);
  const saved=renderPhoto(blue(w,h),{layers:[film('film-135',{label:'',intensity:1})]},w,h).data;
  let wrong=0,count=0;
  for(let y=2;y<h-2;y+=3)for(let x=2;x<w-2;x+=3){
   const u=(x+.5)/w-.5,v=(y+.5)/h-.5,[a,b,c,d]=view.turn;
   const fx=Math.floor((u*a!+v*b!+.5)*width),fy=Math.floor((u*c!+v*d!+.5)*height);
   const one=at(live,width,fx,fy),two=at(saved,w,x,y);
   count++;
   // Half a pixel of rounding shows only on the edges.
   if(Math.max(...one.map((value,i)=>Math.abs(value-two[i]!)))>90)wrong++;
  }
  assert.ok(wrong/count<.04,`${wrong} of ${count} differ at ${degrees}`);
 }
});

test('a full size export keeps the pixels of the photo until memory runs out',()=>{
 const edit={...freshEdit(),layers:[film('film-135')]};
 const {width,height}=photoExportPlan(4000,3000,edit,'Original');
 expect(Math.abs(width*photoShare('film-135')-4000)).toBeLessThan(2);
 expect(width/height).toBeCloseTo(4/3,3);
 const large=photoExportPlan(6000,4000,edit,'Original');
 expect(large.width).toBeGreaterThan(6000);
 expect(large.width*large.height).toBeLessThanOrEqual(36_000_000);
 expect(photoExportPlan(4000,3000,edit,'4K')).toEqual({width:3840,height:2880,reduced:false});
 expect(photoExportPlan(4000,3000,{...edit,layers:[film('film-135',{enabled:false})]},'Original')).toEqual({width:4000,height:3000,reduced:false});
 // A photo over the limit still gets the largest export that fits, and a phone with more memory has room for the film.
 const reduced=photoExportPlan(8000,6000,edit,'Original');
 expect(reduced.reduced).toBe(true);
 expect(reduced.width*reduced.height).toBeLessThanOrEqual(36_000_000);
 const roomy=photoExportPlan(8000,6000,edit,'Original',Infinity,65_000_000);
 expect(roomy.reduced).toBe(false);
 expect(roomy.width).toBeGreaterThan(8000);
 expect(roomy.width*roomy.height).toBeLessThanOrEqual(65_000_000);
 // Film is drawn over the photo, so the gain map of the original no longer describes the export.
 expect(gainMapEdit(edit)).toBeNull();
});

test('signatures, touch tools and comparisons follow the photo inside the film',()=>{
 const layers=[film('film-120')],share=filmShare(layers),[w,h]=[600,600];
 const area=photoArea(share,w,h),box=signatureBox(w,h,share);
 expect(box.x).toBeGreaterThan(area.x);
 expect(box.x+box.width).toBeLessThan(area.x+area.width);
 expect(box.y+box.height).toBeLessThan(area.y+area.height);
 const grain:EffectLayer={id:'g',type:'organic-grain',amount:20,intensity:100,enabled:true};
 const edit={...freshEdit(),layers:[grain,...layers]};
 expect(withoutFilm(edit).layers).toEqual([grain]);
 const plain=freshEdit();
 expect(withoutFilm(plain)).toBe(plain);
 expect(sameFilm(plain,edit).layers).toEqual(layers);
 expect(addBelowFilm(layers,grain).map(layer=>layer.type)).toEqual(['organic-grain','film-120']);
});

test('the edge prints capitals, accents and numbers, and leaves out what does not fit',()=>{
 expect(edgeText('Placa Bogotá 東京 ñ').normalize('NFC')).toBe('PLACA BOGOTÁ Ñ');
 expect(writeText('Á').width).toBe(writeText('A').width);
 expect(writeText('').strokes).toEqual([]);
 const print={film:'film-135',number:0,label:'Granea',width:3,height:2} as const;
 expect(printItems(print,52).flatMap(item=>item.edge==='bottom'?item.text:[])).toEqual(['▸ 0','▸ 0A','▸ 1']);
 for(const {from,to} of printStrokes({...print,number:36},52.4625))for(const [x] of [from,to])expect(x>=1&&x<=51.4625).toBe(true);
});

const photo=(edit=freshEdit()):Photo=>({id:'a',uri:'granea-photos/a.jpg',preview:'granea-photos/a-p.jpg',name:'a',width:3000,height:4000,created:1,favorite:false,edit,history:[{name:'Original',edit:freshEdit(),time:0}]});

test('version 15 libraries open unchanged and version 16 keeps film, its text and panoramic crops',()=>{
 expect(libraryVersion).toBe(16);
 const old={...freshEdit(),crop:'3:2',layers:[{id:'f',type:'frame-35' as const,amount:7,intensity:100,enabled:true}]};
 const before=decodeLibrary(JSON.stringify({...blank,version:15,photos:[photo(old)]}),'file:///d/');
 expect(before.dropped).toBe(0);
 expect(before.library.photos[0]!.edit).toEqual(old);
 for(const crop of ['65:24','24:65'] as const){
  const shot=makeNegative(photo(),{profile:'archive',exposure:0,temperature:0,crop});
  const framed=addStep(shot,{...shot.edit,layers:[film('film-4x5',{label:'x'.repeat(50)})]},'x');
  const {library,dropped}=decodeLibrary(encodeLibrary({...blank,photos:[framed]}),'file:///d/');
  expect(dropped).toBe(0);
  expect(library.photos[0]!.edit.crop).toBe(crop);
  expect(library.photos[0]!.cameraLook?.crop).toBe(crop);
  expect(library.photos[0]!.edit.layers?.[0]?.label).toHaveLength(20);
  expect(library.photos[0]!.history[1]!.edit.layers?.at(-1)).toMatchObject({type:'film-135',label:'Archivo 72'});
 }
});

test('the panoramic format is a capture format, an editor crop and the last step of the gesture',()=>{
 const steps=formatSteps(captureFormats);
 expect([steps[0],steps.at(-1)]).toEqual(['24:65','65:24']);
 expect(isCaptureFormat('65:24')&&isCaptureFormat('24:65')).toBe(true);
 expect(formatLabel('65:24')).toBe('65:24 · Panorámica');
 expect(cropChoices('65:24',undefined)).toMatchObject({value:'65:24'});
 expect(cropChoices('Libre',undefined).items).toEqual(expect.arrayContaining(['65:24','24:65']));
 const {w,h}=cropSize(3000,4000,{...freshEdit(),crop:'65:24'});
 expect(w).toBe(3000);
 expect(w/h).toBeCloseTo(65/24,6);
});

test('the camera with a perforated frame keeps color, grain and dust under the film',()=>{
 for(const grain of [undefined,40]){
  const {layers=[]}=cameraEdit({profile:'archive',film:'Sol 100',fish:true,seed:70,exposure:0,temperature:0,...(grain===undefined?{}:{grain})});
  expect(layers.slice(-2).map(layer=>layer.type)).toEqual(['film-135','fisheye']);
  expect(layers.at(-2)).toMatchObject({amount:35,label:'Archivo 72'});
 }
});
