export type Channel = 'RGB'|'R'|'G'|'B';
export type ColorBand = 'Rojo'|'Naranja'|'Amarillo'|'Verde'|'Cian'|'Azul'|'Violeta'|'Magenta';
export type Mask = {type:'Radial'|'Degradado'|'Pincel'; x:number;y:number;radius:number;exposure:number;contrast:number;saturation:number;invert:boolean};
export type Edit = {
  filter:string; intensity:number; exposure:number;contrast:number;highlights:number;shadows:number;whites:number;blacks:number;
  temperature:number;tint:number;vibrance:number;saturation:number;clarity:number;sharpness:number;fade:number;grain:number;vignette:number;blur:number;
  curves:Record<Channel,number[]>; hsl:Record<ColorBand,[number,number,number]>;
  crop:string; rotation:number; flip:boolean; straighten:number; perspective:number; mask:Mask|null;
};
export const bands:ColorBand[]=['Rojo','Naranja','Amarillo','Verde','Cian','Azul','Violeta','Magenta'];
export const bandColors=['#CE5141','#DD9154','#E5C653','#79AD62','#58A398','#568DC5','#805FC4','#C04F88'];
export const line=[0,.25,.5,.75,1];
export const freshEdit=():Edit=>({filter:'Original',intensity:80,exposure:0,contrast:0,highlights:0,shadows:0,whites:0,blacks:0,temperature:0,tint:0,vibrance:0,saturation:0,clarity:0,sharpness:0,fade:0,grain:0,vignette:0,blur:0,curves:{RGB:[...line],R:[...line],G:[...line],B:[...line]},hsl:Object.fromEntries(bands.map(b=>[b,[0,0,0]])) as Edit['hsl'],crop:'Libre',rotation:0,flip:false,straighten:0,perspective:0,mask:null});
export type Preset={id:string;name:string;category:string;description:string;values:Partial<Edit>};
export const categories=['Todos','Película','Retrato','Vintage','Natural','Cine','B&N'];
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
 {id:'BW5',name:'B&W 05',category:'B&N',description:'Grano grueso, tono cálido',values:{saturation:-100,temperature:8,contrast:14,fade:8,grain:38}}
];
export type Step={name:string;edit:Edit;time:number};
export type Photo={id:string;uri:string;preview:string;name:string;width:number;height:number;created:number;favorite:boolean;albumId?:string;edit:Edit;history:Step[]};
export type Album={id:string;name:string};
export type Recipe={id:string;name:string;description:string;edit:Edit;image?:string};
export type Settings={format:'JPEG'|'PNG';quality:number;size:'Original'|'Alta'|'Media';info:boolean;haptics:boolean};
export const defaults:Settings={format:'JPEG',quality:95,size:'Original',info:false,haptics:true};
export const builtInRecipes:Recipe[]=[
 {id:'r1',name:'Verano analógico',description:'Película · Curvas · Grano',edit:{...freshEdit(),filter:'F400',intensity:85,temperature:8,curves:{...freshEdit().curves,RGB:[.04,.22,.53,.8,.98]}}},
 {id:'r2',name:'Costa fría',description:'Cine · Color · Contraste',edit:{...freshEdit(),filter:'N200',contrast:8}},
 {id:'r3',name:'Urbano suave',description:'F100 · Tonos apagados',edit:{...freshEdit(),filter:'F100',saturation:-10}},
 {id:'r4',name:'B&N clásico',description:'B&N · Curvas · Grano',edit:{...freshEdit(),filter:'BW1',intensity:100,grain:16}}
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
