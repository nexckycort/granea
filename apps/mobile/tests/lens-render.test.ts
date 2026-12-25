import {expect,test} from 'bun:test';
import {paint,photoStages,renderPhoto} from './fixtures/photo-render';
import {asset,decode,pixels} from './fixtures/retouch-skia';
import {readFileSync} from 'node:fs';
import {freshEdit,type Edit} from '../src/editor/model';
import {newLens,type Lens} from '../src/lens/lens';
import type {DepthMap} from '../src/lens/depth';
import {photoArea,photoShare} from '../src/frames/film-geometry';
import {fitsSpatialBudget,type EffectLayer} from '../src/layers/layers';
import type {SkImage} from '@shopify/react-native-skia';

const {makeDepthTexture}=await import('../src/lens/depth-image');
const {refineDepth}=await import('../src/lens/depth-refine');

const W=72,H=54;
const inside=(u:number)=>u>.35&&u<.65;
/** Red subject in front of a blue background, with sharp edges in both the photo and the map. */
const scene=paint(288,216,u=>inside(u)?[200,30,30]:[30,30,200]);
const mapOf=(near:(u:number)=>number):DepthMap=>{
 const data=new Uint8Array(160*120);
 for(let i=0;i<data.length;i++)data[i]=near((i%160+.5)/160);
 return {width:160,height:120,data};
};
const ahead=mapOf(u=>inside(u)?220:40);
const settings=(change:Partial<Lens>):Partial<Edit>=>({lens:{...newLens(),aperture:1.4,...change}});
const pixel=(data:Uint8Array,width:number,x:number,y:number)=>[...data.subarray((y*width+x)*4,(y*width+x)*4+3)];

test('a sharp subject takes no background colour and leaves no halo on it',()=>{
 const {data}=renderPhoto(scene,settings({focus:{x:.5,y:.5}}),W,H,{depth:makeDepthTexture(ahead,.86)});
 for(let x=0;x<W;x++){
  const u=(x+.5)/W,[red,,blue]=pixel(data,W,x,H/2);
  if(u>.38&&u<.62){expect(blue).toBeLessThan(45);expect(red).toBeGreaterThan(185);}
  if(u<.32||u>.68){expect(red).toBeLessThan(45);expect(blue).toBeGreaterThan(185);}
 }
},60_000);

test('a blurred foreground spills softly over what is in focus behind it',()=>{
 const {data}=renderPhoto(scene,settings({aperture:.35,focus:{x:.1,y:.5}}),W,H,{depth:makeDepthTexture(ahead,.86)});
 const red=Array.from({length:W},(_,x)=>pixel(data,W,x,H/2)[0]);
 const edge=Math.round(.35*W);
 // Wider than any lens the app offers, because discs under two pixels fade out and this picture is tiny. The radius is 3.8.
 expect(red[edge-2]).toBeGreaterThan(150);
 expect(red[edge-3]).toBeGreaterThan(45);
 expect(red[edge-3]).toBeLessThan(150);
 expect(red[edge-6]).toBeLessThan(35);
 expect(red[2]).toBeLessThan(40);
 expect(red[W/2]).toBeGreaterThan(170);
},60_000);

test('closing the aperture leaves the photo as it was, and a flat scene in focus stays sharp',()=>{
 const stripes=paint(W,H,(_u,_v,x)=>x%4<2?[60,60,60]:[190,190,190]);
 const plain=renderPhoto(stripes,{},W,H).data;
 const flat=renderPhoto(stripes,settings({}),W,H,{depth:makeDepthTexture(mapOf(()=>128),.5)}).data;
 let worst=0;
 for(let i=0;i<plain.length;i++)worst=Math.max(worst,Math.abs(plain[i]-flat[i]));
 expect(worst).toBeLessThanOrEqual(2);
},60_000);

test('preview and export agree at twice the size, with a crop, on a measured photo',()=>{
 const photo=asset('person.jpg'),stored=decode(readFileSync(import.meta.dir+'/fixtures/depth/person.png'));
 const bytes=pixels(stored),map:DepthMap={width:stored.width(),height:stored.height(),data:Uint8Array.from({length:bytes.length/4},(_,i)=>bytes[i*4])};
 const side=36,edit={...settings({glow:20,catEye:40}),crop:'1:1'},depth=makeDepthTexture(map,.8);
 const small=renderPhoto(photo,edit,side,side,{depth}).data,large=renderPhoto(photo,edit,side*2,side*2,{depth}).data;
 let sum=0;
 for(let y=0;y<side;y++)for(let x=0;x<side;x++)for(let c=0;c<3;c++){
  const at=(y*4*side+x*2)*4+c;
  sum+=Math.abs(small[(y*side+x)*4+c]-(large[at]+large[at+4]+large[at+side*8]+large[at+side*8+4])/4);
 }
 expect(sum/(side*side*3)).toBeLessThan(5);
},120_000);

test('blurred layers stay small on a 50 MP export, and every stage reads only finished images',()=>{
 const input={image:scene,depth:makeDepthTexture(ahead,.86),width:8192,height:6144,sourceW:8192,sourceH:6144};
 const {stages}=photoStages({...input,edit:{...freshEdit(),...settings({glow:30})}});
 const small=stages.filter(stage=>stage.small);
 expect(small.length).toBe(6);
 for(const stage of small)expect(Math.min(stage.width,stage.height)).toBeLessThanOrEqual(960);
 for(const [index,stage] of stages.entries())for(const need of stage.needs)expect(need).toBeLessThan(index);
 expect(stages.at(-1)!).toMatchObject({width:8192,height:6144});
});

test('an export refuses to leave the blur out, and a preview shows the photo while it is measured',()=>{
 const input={image:scene as SkImage,edit:{...freshEdit(),...settings({})},width:W,height:H,sourceW:288,sourceH:216};
 expect(()=>photoStages(input)).toThrow('profundidad');
 expect(photoStages({...input,preview:{}}).stages.some(stage=>stage.small)).toBe(false);
});

test('refining moves a blurry edge of the map onto the edge of the photo',()=>{
 const width=80,height=40,ramp=new Uint8Array(width*height),colors=new Uint8Array(width*height*4);
 for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i++){
  // The model puts the edge four places away from the real one, at 40.
  ramp[i]=Math.round(40+170*Math.min(1,Math.max(0,(x-40)/8)));
  colors.set(x<40?[30,40,60,255]:[210,180,150,255],i*4);
 }
 const steps=refineDepth({width,height,data:ramp},{width,height,pixels:colors});
 let step=steps.next();
 while(!step.done)step=steps.next();
 const row=[...step.value.data.subarray(20*width,21*width)],before=[...ramp.subarray(20*width,21*width)];
 const error=(values:number[])=>values.reduce((sum,value,x)=>sum+Math.abs(value-(x<40?40:210)),0);
 expect(error(row)).toBeLessThan(error(before)*.7);
 expect(row[10]).toBe(40);expect(row[70]).toBe(210);
});

const layers:EffectLayer[]=[
 {id:'g',type:'film-halation',amount:60,intensity:100,enabled:true},
 {id:'f',type:'film-stock',film:'Ocaso 400',amount:0,intensity:100,enabled:true},
 {id:'n',type:'organic-grain',amount:0,intensity:100,enabled:true},
 {id:'b',type:'film-135',amount:1,label:'',intensity:100,enabled:true},
];

test('a lens, a glow, a film and its border fit together, and the border only makes the photo smaller',()=>{
 const edit=settings({focus:{x:.5,y:.5}}),depth=makeDepthTexture(ahead,.86);
 expect(fitsSpatialBudget(layers,undefined,undefined,edit.lens)).toBe(true);
 const bare=renderPhoto(scene,{...edit,layers:layers.slice(0,3)},W,H,{depth}),framed=renderPhoto(scene,{...edit,layers},W,H,{depth});
 // The border needs no stage of its own.
 expect(framed.stages).toBe(bare.stages);
 const area=photoArea(photoShare('film-135'),W,H);
 for(const u of [.1,.25,.45,.55,.75,.9]){
  const inner=pixel(framed.data,W,Math.floor(area.x+u*area.width),H/2),outer=pixel(bare.data,W,Math.floor(u*W),H/2);
  for(let c=0;c<3;c++)expect(Math.abs(inner[c]-outer[c])).toBeLessThan(12);
 }
},120_000);

test('sliders of the film reuse the finished lens blur',()=>{
 const input={image:scene as SkImage,depth:makeDepthTexture(ahead,.86),width:W,height:H,sourceW:288,sourceH:216},base={...freshEdit(),...settings({})};
 const one=photoStages({...input,edit:{...base,layers}}).stages,two=photoStages({...input,edit:{...base,layers:layers.map(layer=>layer.type==='film-stock'?{...layer,amount:1}:layer)}}).stages;
 const changed=one.map((stage,index)=>stage.inputs.some((value,i)=>value!==two[index].inputs[i]));
 expect(changed.slice(0,-1)).not.toContain(true);
 expect(changed.at(-1)).toBe(true);
});
