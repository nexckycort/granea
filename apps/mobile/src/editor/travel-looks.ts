import type {Preset} from './presets';

// Saved edits store only the filter id. Keep the first rendering out of the picker.
export const originalPanela={id:'via-panela',name:'Panela',category:'Viaje',description:'Luz de miel, verdes profundos y sombras cálidas',values:{
  temperature:17,contrast:9,highlights:-15,grain:14,vignette:9,
  curves:{RGB:[.018,.185,.49,.795,.98],R:[.015,.265,.535,.795,1],G:[0,.24,.5,.765,.995],B:[.01,.215,.435,.66,.92]},
  hsl:{Naranja:[3,7,5],Amarillo:[-12,14,6],Verde:[12,-17,-19],Azul:[-9,-33,0]},
 }} as const satisfies Preset;

export const originalRecreo={id:'via-recreo',name:'Recreo 00',category:'Viaje',description:'Grano de desechable, luz crema y sombras menta',values:{
  exposure:6,temperature:8,highlights:-24,grain:33,saturation:-12,
  curves:{RGB:[.065,.225,.55,.815,.965],R:[0,.19,.51,.815,1],G:[.015,.275,.53,.775,.98],B:[.028,.26,.475,.705,.925]},
  hsl:{Amarillo:[-10,16,11],Verde:[24,-10,5],Cian:[-20,-16,4],Azul:[-30,-44,22]},
 }} as const satisfies Preset;

export const originalCordillera={id:'via-cordillera',name:'Cordillera',category:'Viaje',description:'Verdes esmeralda, cielos pálidos y detalle nítido',values:{
  contrast:14,clarity:12,grain:8,shadows:8,saturation:-9,
  curves:{RGB:[.045,.205,.495,.805,.985],R:[0,.21,.475,.765,1],G:[.015,.27,.515,.755,.985],B:[.032,.27,.505,.75,.97]},
  hsl:{Naranja:[-4,12,6],Amarillo:[18,-23,2],Verde:[29,21,-13],Cian:[-10,-20,0],Azul:[-22,-46,23]},
 }} as const satisfies Preset;

export function currentTravelId(id:string){
 if(id===originalCordillera.id)return 'via-cordillera-v2';
 if(id===originalPanela.id)return 'via-panela-v2';
 if(id===originalRecreo.id)return 'via-recreo-v2';
 return id;
}

export const travelLooks=[
 {id:'via-panela-v2',name:'Panela',category:'Viaje',description:'Piel luminosa, dorados suaves y cielos azules',values:{
  grain:18,vignette:2,
  curves:{RGB:[.008,.251,.62,.85,.99],R:[.019,.25,.52,.755,.98],G:[0,.25,.5,.76,1],B:[0,.26,.53,.77,1]},
  luminanceCurve:[0,.25,.525,.763,1],
  hsl:{Rojo:[1,-4,9],Naranja:[1,-9,-20],Amarillo:[-3,6,-8],Verde:[-5,8,2],Azul:[0,-4,-40],Magenta:[7,-8,6]},
 }},
 {id:'via-bahia',name:'Bahía 120',category:'Viaje',description:'Azules de bahía, prados oliva y luz suave',values:{
  temperature:0,highlights:-19,grain:10,vignette:23,saturation:-8,
  curves:{RGB:[.016,.174,.475,.79,.97],R:[0,.25,.495,.765,1],B:[.01,.245,.515,.77,.975]},
  hsl:{Naranja:[-2,3,6],Amarillo:[-5,-12,3],Verde:[-44,-26,-9],Cian:[9,13,5],Azul:[-23,18,8]},
 }},
 {id:'via-cordillera-v2',name:'Cordillera',category:'Viaje',description:'Verdes de bosque, piel cálida y sombras definidas',values:{
  grain:8,
  curves:{RGB:[0,.22,.53,.81,.988],R:[.006,.233,.505,.795,1],G:[0,.215,.5,.715,.99],B:[0,.25,.47,.718,.987]},
  hsl:{Rojo:[6,10,0],Naranja:[-5,-12,8],Amarillo:[39,-61,8],Verde:[33,-19,-4],Cian:[-2,4,-30],Azul:[6,-71,23],Violeta:[16,0,-8],Magenta:[13,-2,-7]},
 }},
 {id:'via-recreo-v2',name:'Recreo 00',category:'Viaje',description:'Cielos azules, piel dorada y sombras petróleo con grano',values:{
  grain:33,vignette:4,
  curves:{RGB:[.03,.252,.6,.815,1],R:[.003,.21,.458,.802,1],G:[.02,.26,.526,.77,.979],B:[.012,.284,.552,.758,.962]},
  hsl:{Rojo:[12,-3,-16],Naranja:[-3,13,2],Amarillo:[0,-12,7],Verde:[10,4,-8],Cian:[2,10,-6],Azul:[3,35,-43],Magenta:[23,11,-5]},
 }},
 {id:'via-salitre',name:'Salitre',category:'Viaje',description:'Agua turquesa, pastos ocres y roca oscura',values:{
  contrast:18,sharpness:14,highlights:-16,grain:17,saturation:-23,
  curves:{RGB:[.035,.215,.5,.79,.96],R:[0,.24,.525,.775,1],G:[.02,.265,.505,.745,.99],B:[.02,.235,.47,.735,.985]},
  hsl:{Naranja:[0,11,3],Amarillo:[-30,-12,4],Verde:[-56,-47,-7],Cian:[-4,23,-4],Azul:[-53,6,4]},
 }},
] as const satisfies Preset[];
