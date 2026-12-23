import type {Point} from '../selective/points';
import type {PhotoStamp} from '../stamp/photo-stamp';
import type {Composition} from '../composition/composition';
import type {CameraLook} from '../camera/analog-camera';
import {layerPresets} from '../layers/layer-presets';
import type {EffectLayer} from '../layers/layers';
import {scaleDevelop,type Develop} from './develop';
import {scaleCleanup,type Cleanup} from './cleanup';
import {scaleEyes,type EyeEdit} from '../makeup/eye-tools';
import {scaleMakeup,type Makeup} from '../makeup/makeup';
import type {PhotoFace} from '../makeup/face';
import {shareableEdit,type PersonRetouch} from '../makeup/person-edit';

export type Channel = 'RGB'|'R'|'G'|'B';
export type ColorBand = 'Rojo'|'Naranja'|'Amarillo'|'Verde'|'Cian'|'Azul'|'Violeta'|'Magenta';
export type Mask = {type:'Radial'|'Degradado'|'Pincel'; x:number;y:number;radius:number;exposure:number;contrast:number;saturation:number;invert:boolean};
export type Edit = {
  points?:Point[];
  layers?: EffectLayer[];
  develop?: Develop;
  cleanup?: Cleanup;
  composition?: Composition;
  stamp?: PhotoStamp;
  eyes?: EyeEdit;
  makeup?: Makeup;
  people?: PersonRetouch[];
  filter:string; intensity:number; exposure:number;contrast:number;highlights:number;shadows:number;whites:number;blacks:number;
  temperature:number;tint:number;vibrance:number;saturation:number;clarity:number;sharpness:number;fade:number;grain:number;vignette:number;blur:number;
  luminanceCurve?:number[];
  curves:Record<Channel,number[]>; hsl:Record<ColorBand,[number,number,number]>;
  crop:string; rotation:number; flip:boolean; straighten:number; perspective:number; mask:Mask|null;
};
export const bands:ColorBand[]=['Rojo','Naranja','Amarillo','Verde','Cian','Azul','Violeta','Magenta'];
export const bandColors=['#CE5141','#DD9154','#E5C653','#79AD62','#58A398','#568DC5','#805FC4','#C04F88'];
export const line=[0,.25,.5,.75,1];
export const freshEdit=():Edit=>({filter:'Original',intensity:80,exposure:0,contrast:0,highlights:0,shadows:0,whites:0,blacks:0,temperature:0,tint:0,vibrance:0,saturation:0,clarity:0,sharpness:0,fade:0,grain:0,vignette:0,blur:0,curves:{RGB:[...line],R:[...line],G:[...line],B:[...line]},hsl:Object.fromEntries(bands.map(b=>[b,[0,0,0]])) as Edit['hsl'],crop:'Libre',rotation:0,flip:false,straighten:0,perspective:0,mask:null});
export type Preset={id:string;name:string;category:string;description:string;values:Partial<Edit>};
export const categories=['Todos','Película','Retrato','Vintage','Natural','Cine','B&N','C','L','G','Leica'];
export const presets:Preset[]=[
 {id:'Original',name:'Original',category:'Todos',description:'Sin filtro',values:{}},
 {id:'F100',name:'F100',category:'Película',description:'Película suave y natural',values:{temperature:12,contrast:8,grain:12,fade:9}},
 {id:'F200',name:'F200',category:'Película',description:'Sombras verdes, luz cálida',values:{temperature:17,tint:-10,shadows:13,grain:22,saturation:-7}},
 {id:'F400',name:'F400',category:'Película',description:'Contraste y grano de película',values:{temperature:8,contrast:19,grain:30,fade:7}},
 {id:'F500',name:'F500',category:'Película',description:'Nocturna, sombras frías',values:{temperature:-12,shadows:14,contrast:10,grain:34,vignette:8}},
 {id:'F600',name:'F600',category:'Película',description:'Día nublado, tonos suaves',values:{temperature:-4,highlights:-10,fade:12,grain:16,saturation:-8}},
 {id:'P100',name:'P100',category:'Retrato',description:'Piel natural y tonos delicados',values:{temperature:7,highlights:-15,shadows:15,contrast:-6}},
 {id:'P200',name:'P200',category:'Retrato',description:'Luz suave, retrato cálido',values:{temperature:20,tint:5,fade:7,saturation:-10}},
 {id:'P400',name:'P400',category:'Retrato',description:'Retrato editorial',values:{temperature:9,contrast:10,vibrance:12,grain:15}},
 {id:'P500',name:'P500',category:'Retrato',description:'Retrato con carácter',values:{contrast:14,highlights:-18,shadows:-8,saturation:-12,grain:9}},
 {id:'V100',name:'V100',category:'Vintage',description:'Recuerdos en papel',values:{fade:24,temperature:22,saturation:-18,grain:18}},
 {id:'V200',name:'V200',category:'Vintage',description:'Color lavado y verde oliva',values:{fade:18,tint:-12,saturation:-23,grain:30}},
 {id:'V300',name:'V300',category:'Vintage',description:'Cálido y nostálgico',values:{temperature:28,highlights:-15,fade:15,grain:27}},
 {id:'V400',name:'V400',category:'Vintage',description:'Ámbar profundo',values:{temperature:20,fade:26,saturation:-22,grain:34,vignette:14}},
 {id:'V500',name:'V500',category:'Vintage',description:'Verde oliva deslavado',values:{tint:-18,fade:30,saturation:-30,grain:12,shadows:12}},
 {id:'N100',name:'N100',category:'Natural',description:'Color fiel y luz limpia',values:{vibrance:13,shadows:10,highlights:-12}},
 {id:'N200',name:'N200',category:'Natural',description:'Paisaje de costa',values:{temperature:-10,vibrance:19,contrast:12}},
 {id:'N300',name:'N300',category:'Natural',description:'Luz de montaña',values:{clarity:13,contrast:11,shadows:15}},
 {id:'N400',name:'N400',category:'Natural',description:'Hora dorada',values:{temperature:14,highlights:-10,vibrance:16,shadows:6}},
 {id:'C100',name:'C100',category:'Cine',description:'Luz dorada y sombras frías',values:{temperature:15,tint:-7,contrast:21,fade:8,vignette:10}},
 {id:'C200',name:'C200',category:'Cine',description:'Cine de autor',values:{contrast:22,saturation:-22,grain:15,temperature:-7}},
 {id:'C400',name:'C400',category:'Cine',description:'Crepúsculo',values:{temperature:18,highlights:-20,shadows:12,vignette:18,fade:12}},
 {id:'C500',name:'C500',category:'Cine',description:'Contraste de telémetro',values:{contrast:18,saturation:-4,temperature:-4,vignette:12,grain:8}},
 {id:'C600',name:'C600',category:'Cine',description:'Sombras profundas, rojos vivos',values:{contrast:26,shadows:-10,highlights:-20,vibrance:8,vignette:16,temperature:-6}},
 {id:'BW1',name:'B&W 01',category:'B&N',description:'Blanco y negro clásico',values:{saturation:-100,contrast:23,grain:12}},
 {id:'BW2',name:'B&W 02',category:'B&N',description:'Monocromo suave',values:{saturation:-100,fade:15,shadows:17,grain:27}},
 {id:'BW3',name:'B&W 03',category:'B&N',description:'Contraste profundo',values:{saturation:-100,contrast:40,grain:20,vignette:18}},
 {id:'BW4',name:'B&W 04',category:'B&N',description:'Contraste de impresión',values:{saturation:-100,contrast:34,clarity:14,vignette:22,grain:18}},
 {id:'BW5',name:'B&W 05',category:'B&N',description:'Grano grueso, tono cálido',values:{saturation:-100,temperature:8,contrast:14,fade:8,grain:38}},
 {id:'C1',name:'C1',category:'C',description:'Color vivo con un matiz rosado',values:{exposure:7,contrast:18,vibrance:24,tint:6,temperature:-3}},
 {id:'C2',name:'C2',category:'C',description:'Color vivo y contraste moderado',values:{exposure:3,contrast:11,vibrance:20,saturation:5}},
 {id:'C3',name:'C3',category:'C',description:'Color vivo con luces cálidas',values:{temperature:8,contrast:14,vibrance:21,highlights:-8}},
 {id:'C4',name:'C4',category:'C',description:'Primarios intensos y luces suaves',values:{contrast:19,vibrance:26,saturation:-5,highlights:-13}},
 {id:'C5',name:'C5',category:'C',description:'Calidez y negros ligeramente lavados',values:{temperature:14,contrast:10,vibrance:23,saturation:-6,fade:8}},
 {id:'C6',name:'C6',category:'C',description:'Color intenso con balance frío',values:{temperature:-8,contrast:15,vibrance:25,saturation:-6}},
 {id:'C7',name:'C7',category:'C',description:'Primarios vivos y sombras frías',values:{temperature:-5,contrast:17,highlights:-13,vibrance:23,saturation:-7,blacks:-8}},
 {id:'C8',name:'C8',category:'C',description:'Primarios saturados y neutros suaves',values:{contrast:12,vibrance:26,saturation:-9,fade:6,highlights:-9}},
 {id:'C9',name:'C9',category:'C',description:'Primarios intensos y negros profundos',values:{temperature:6,contrast:23,vibrance:24,saturation:-7,blacks:-9}},
 {id:'L1',name:'L1',category:'L',description:'Montaña con cielo fresco y sombras abiertas',values:{temperature:-8,shadows:13,highlights:-17,clarity:8}},
 {id:'L2',name:'L2',category:'L',description:'Montaña con luz cálida y relieve definido',values:{temperature:9,shadows:8,highlights:-10,clarity:14,contrast:9}},
 {id:'L3',name:'L3',category:'L',description:'Montaña con atmósfera fría y contraste suave',values:{temperature:-13,fade:10,contrast:-6,highlights:-12}},
 {id:'L4',name:'L4',category:'L',description:'Valles y bosques con vegetación intensa',values:{temperature:-8,tint:-9,vibrance:18,contrast:15,shadows:-7}},
 {id:'L5',name:'L5',category:'L',description:'Valles y bosques con verdes suaves',values:{tint:-7,vibrance:9,saturation:-9,fade:9,shadows:11}},
 {id:'L6',name:'L6',category:'L',description:'Valles y bosques con sombras densas',values:{tint:-9,contrast:18,shadows:-9,highlights:-14,vibrance:13}},
 {id:'L7',name:'L7',category:'L',description:'Costa luminosa con arena cálida',values:{temperature:8,exposure:5,whites:8,highlights:-14,vibrance:15}},
 {id:'L8',name:'L8',category:'L',description:'Costa con azules suaves y luz difusa',values:{temperature:-9,fade:9,contrast:-5,vibrance:14,highlights:-15}},
 {id:'L9',name:'L9',category:'L',description:'Costa con azules fríos y contraste marcado',values:{temperature:-12,tint:-2,contrast:19,shadows:-10,highlights:-12,vibrance:15}},
 {id:'L10',name:'L10',category:'L',description:'Desierto con arena dorada y luces suaves',values:{temperature:19,highlights:-19,shadows:10,vibrance:9}},
 {id:'L11',name:'L11',category:'L',description:'Desierto con ocres intensos y relieve definido',values:{temperature:13,tint:5,contrast:17,clarity:12,highlights:-13,vibrance:11}},
 {id:'L12',name:'L12',category:'L',description:'Desierto con tonos de tierra suaves',values:{temperature:10,tint:3,fade:13,saturation:-12,shadows:9,highlights:-10}},
 {id:'G1',name:'G1',category:'G',description:'Retrato con calidez suave y contraste ligero',values:{temperature:7,contrast:6,vibrance:10}},
 {id:'G2',name:'G2',category:'G',description:'Retrato cálido con tonos amarillos y naranjas',values:{temperature:21,tint:3,vibrance:13,highlights:-7}},
 {id:'G3',name:'G3',category:'G',description:'Retrato con luces cremosas y contraste sutil',values:{temperature:4,contrast:6,highlights:-9,blacks:-4,vibrance:7}},
 {id:'G4',name:'G4',category:'G',description:'Retrato frío con una dominante azul',values:{temperature:-16,tint:4,contrast:9,vibrance:10}},
 {id:'G5',name:'G5',category:'G',description:'Retrato azulado con color apagado',values:{temperature:-13,saturation:-17,vibrance:5,shadows:6}},
 {id:'G6',name:'G6',category:'G',description:'Retrato neutro con colores luminosos',values:{exposure:4,vibrance:16,contrast:5,highlights:-8}},
 {id:'G7',name:'G7',category:'G',description:'Retrato neutro con color contenido',values:{saturation:-14,contrast:4,highlights:-7,shadows:6}},
 {id:'G8',name:'G8',category:'G',description:'Retrato dorado con color vivo',values:{temperature:17,tint:3,vibrance:16,contrast:9}},
 {id:'G9',name:'G9',category:'G',description:'Retrato cálido con colores apagados',values:{temperature:14,saturation:-12,fade:6,shadows:5}},
 {id:'leica-std',name:'STD',category:'Leica',description:'Contraste moderado y color equilibrado',values:{contrast:7,vibrance:4}},
 {id:'leica-nat',name:'NAT',category:'Leica',description:'Color suave y transiciones delicadas',values:{saturation:-10,contrast:4,highlights:-9,shadows:6}},
 {id:'leica-viv',name:'VIV',category:'Leica',description:'Color intenso y contraste fuerte',values:{contrast:21,saturation:17,vibrance:12}},
 {id:'leica-bw+nat',name:'BW+NAT',category:'Leica',description:'Blanco y negro de gradación suave',values:{saturation:-100,contrast:3,highlights:-9,shadows:8}},
 {id:'leica-bw+hc',name:'BW+HC',category:'Leica',description:'Blanco y negro de alto contraste',values:{saturation:-100,contrast:33,blacks:-12,whites:9}},
 {id:'leica-pur',name:'PUR',category:'Leica',description:'Color equilibrado y contraste suave',values:{exposure:4,contrast:-5,highlights:-8,shadows:6}},
 {id:'leica-cine',name:'CINE',category:'Leica',description:'Cine cálido con luces suaves',values:{temperature:12,contrast:4,highlights:-18,saturation:-6}},
 {id:'leica-slv',name:'SLV',category:'Leica',description:'Frío acerado con sombras abiertas',values:{temperature:-14,saturation:-19,shadows:9,whites:8}},
 {id:'leica-ble',name:'BLE',category:'Leica',description:'Azules fríos y color apagado',values:{temperature:-19,saturation:-34,contrast:8,fade:5}},
 {id:'leica-tel',name:'TEL',category:'Leica',description:'Azul verdoso de contraste moderado',values:{temperature:-15,tint:12,contrast:8,saturation:-6}},
 {id:'leica-brs',name:'BRS',category:'Leica',description:'Luz dorada y tonos medios cálidos',values:{temperature:24,vibrance:13,highlights:-8,whites:7}},
 {id:'leica-chr',name:'CHR',category:'Leica',description:'Paleta apagada con contraste sutil',values:{saturation:-20,contrast:7,highlights:-8}},
 {id:'leica-cls',name:'CLS',category:'Leica',description:'Cine cálido con color lavado',values:{temperature:13,saturation:-18,contrast:22,fade:11}},
 {id:'leica-cnt',name:'CNT',category:'Leica',description:'Retrato natural con un matiz rojizo',values:{shadows:15,temperature:5,tint:-6,saturation:-4}},
 {id:'leica-sep',name:'SEP',category:'Leica',description:'Tonos ocres de fotografía antigua',values:{temperature:38,saturation:-79,fade:12}},
 {id:'leica-blu',name:'BLU',category:'Leica',description:'Azul frío inspirado en la cianotipia',values:{temperature:-44,tint:13,saturation:-75,contrast:12}},
 {id:'leica-sel',name:'SEL',category:'Leica',description:'Tonos fríos y contraste suave',values:{temperature:-17,tint:-8,saturation:-88,contrast:-6}},
 {id:'leica-etn',name:'ETN',category:'Leica',description:'Color intenso con un matiz magenta',values:{contrast:24,saturation:18,tint:-18}}
];
export type Step={name:string;edit:Edit;time:number};
export type Photo={id:string;uri:string;preview:string;thumb?:string;name:string;width:number;height:number;created:number;takenAt?:number|null;favorite:boolean;albumId?:string;cameraLook?:CameraLook;face?:PhotoFace|null;edit:Edit;history:Step[]};
export type Album={id:string;name:string};
export type Recipe={id:string;name:string;description:string;edit:Edit;image?:string;category?:string;favorite?:boolean;strength?:number};
export type Settings={signature?:boolean;format:'JPEG'|'PNG';quality:number;size:'Original'|'4K'|'Alta'|'Media'|'1080 px';info:boolean;haptics:boolean};
export const defaults:Settings={format:'JPEG',quality:95,size:'Original',info:false,haptics:true};
export const builtInRecipes:Recipe[]=[
 {id:'r1',name:'Verano analógico',description:'Película · Curvas · Grano',edit:{...freshEdit(),filter:'F400',intensity:85,temperature:8,curves:{...freshEdit().curves,RGB:[.04,.22,.53,.8,.98]}}},
 {id:'r2',name:'Costa fría',description:'Cine · Color · Contraste',edit:{...freshEdit(),filter:'N200',contrast:8}},
 {id:'r3',name:'Urbano suave',description:'F100 · Tonos apagados',edit:{...freshEdit(),filter:'F100',saturation:-10}},
 {id:'r4',name:'B&N clásico',description:'B&N · Curvas · Grano',edit:{...freshEdit(),filter:'BW1',intensity:100,grain:16}},
 ...layerPresets.map(([name,...settings],index)=>({
  id:'granea-layers-'+(index+1),name,description:'Capas de Granea',
  edit:{...freshEdit(),layers:settings.map(([type,amount],layer)=>({id:'preset-'+layer,type,amount,intensity:100,enabled:true}))},
 })),
];
export const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
export function effective(edit:Edit):Edit{
 const p=presets.find(x=>x.id===edit.filter);
 const result={...edit};
 for(const [key,value] of Object.entries(p?.values??{})){
  if(typeof value==='number' && typeof result[key as keyof Edit]==='number'){
    (result as unknown as Record<string,unknown>)[key]=clamp((result[key as keyof Edit] as number)+value*edit.intensity/100,-100,100);
  }
 }
 return result;
}
export function cropSize(width:number,height:number, edit:Edit){
 if(edit.composition?.kind==='half-frame'){
  const area=width*height;
  width=Math.sqrt(area*1.5);height=width/1.5;
 }
 const rotated=Math.abs(Math.round(edit.rotation/90))%2===1;
 const w=rotated?height:width,h=rotated?width:height;
 const [a,b]=edit.crop.split(':').map(Number); const ratio=a/b;
 if(!Number.isFinite(ratio)||ratio<=0)return {w,h,sourceW:w,sourceH:h};
 return {w:Math.min(w,h*ratio),h:Math.min(h,w/ratio),sourceW:w,sourceH:h};
}
export const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,9);
export function addStep(photo:Photo,edit:Edit,name:string):Photo{
 if(JSON.stringify(photo.edit)===JSON.stringify(edit))return photo;
 return {...photo,edit,history:[photo.history[0]??{name:'Original',edit:freshEdit(),time:Date.now()},...[...photo.history.slice(1),{name,edit,time:Date.now()}].slice(-79)]};
}

export function photoRecipeEdit(current:Edit,recipe:Recipe):Edit{
 if(recipe.strength===0)return current;
 const {crop,rotation,flip,straighten,perspective,composition,stamp,mask}=current;
 return {...scaleRecipe(recipe.edit,recipe.strength??100),points:current.points,people:current.people,crop,rotation,flip,straighten,perspective,composition,stamp,mask};
}

export function applyPhotoRecipe(photo:Photo,recipe:Recipe):Photo{
 if(recipe.strength===0)return photo;
 return addStep(photo,photoRecipeEdit(photo.edit,recipe),'Preset · '+recipe.name);
}

/**
 * Pasting carries the look of another photo. Geometry, masks and other content tied to one photo stay with the target.
 * Makeup settings are part of the look and are pasted on the main face. The faces, and the retouching of other people, never leave their photo.
 */
export function pastedEdit(current:Edit,copied:Edit):Edit{
 const {crop,rotation,flip,straighten,perspective,composition,stamp,mask}=current;
 return {...shareableEdit(copied),points:current.points,people:current.people,crop,rotation,flip,straighten,perspective,composition,stamp,mask};
}

export function pastePhotoEdit(photo:Photo,copied:Edit):Photo{
 return addStep(photo,pastedEdit(photo.edit,copied),'Pegar edición');
}

export const recipeNumericKeys=['exposure','contrast','highlights','shadows','whites','blacks','temperature','tint',
 'vibrance','saturation','clarity','sharpness','fade','grain','vignette','blur'] as const;
export function scaleRecipe(edit:Edit,strength:number):Edit{
 const scale=clamp(strength,0,100)/100;
 if(scale===1)return edit;
 const output={...edit,intensity:edit.intensity*scale,curves:{...edit.curves},hsl:{...edit.hsl}};
 for(const key of recipeNumericKeys)output[key]=edit[key]*scale;
 if(edit.luminanceCurve)output.luminanceCurve=edit.luminanceCurve.map((value,index)=>line[index]+(value-line[index])*scale);
 for(const channel of ['RGB','R','G','B'] as const)output.curves[channel]=edit.curves[channel].map((point,index)=>index/4+(point-index/4)*scale);
 for(const band of bands){
  const [h,s,l]=edit.hsl[band];
  output.hsl[band]=[h*scale,s*scale,l*scale];
 }
 if(edit.mask)output.mask={...edit.mask,exposure:edit.mask.exposure*scale,contrast:edit.mask.contrast*scale,saturation:edit.mask.saturation*scale};
 output.layers=edit.layers?.map(layer=>({...layer,intensity:layer.intensity*scale}));
 output.develop=scaleDevelop(edit.develop,scale);
 output.cleanup=scaleCleanup(edit.cleanup,scale);
 output.eyes=scaleEyes(edit.eyes,scale);
 output.makeup=scaleMakeup(edit.makeup,scale);
 return output;
}
