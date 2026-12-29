import type {Preset} from './presets';

export const travelLooks=[
 {id:'via-panela',name:'Panela',category:'Viaje',description:'Luz de miel, verdes profundos y sombras cálidas',values:{
  temperature:17,contrast:9,highlights:-15,grain:14,vignette:9,
  curves:{RGB:[.018,.185,.49,.795,.98],R:[.015,.265,.535,.795,1],G:[0,.24,.5,.765,.995],B:[.01,.215,.435,.66,.92]},
  hsl:{Naranja:[3,7,5],Amarillo:[-12,14,6],Verde:[12,-17,-19],Azul:[-9,-33,0]},
 }},
 {id:'via-bahia',name:'Bahía 120',category:'Viaje',description:'Azules de bahía, prados oliva y luz suave',values:{
  temperature:0,highlights:-19,grain:10,vignette:23,saturation:-8,
  curves:{RGB:[.016,.174,.475,.79,.97],R:[0,.25,.495,.765,1],B:[.01,.245,.515,.77,.975]},
  hsl:{Naranja:[-2,3,6],Amarillo:[-5,-12,3],Verde:[-44,-26,-9],Cian:[9,13,5],Azul:[-23,18,8]},
 }},
 {id:'via-cordillera',name:'Cordillera',category:'Viaje',description:'Verdes esmeralda, cielos pálidos y detalle nítido',values:{
  contrast:14,clarity:12,grain:8,shadows:8,saturation:-9,
  curves:{RGB:[.045,.205,.495,.805,.985],R:[0,.21,.475,.765,1],G:[.015,.27,.515,.755,.985],B:[.032,.27,.505,.75,.97]},
  hsl:{Naranja:[-4,12,6],Amarillo:[18,-23,2],Verde:[29,21,-13],Cian:[-10,-20,0],Azul:[-22,-46,23]},
 }},
 {id:'via-recreo',name:'Recreo 00',category:'Viaje',description:'Grano de desechable, luz crema y sombras menta',values:{
  exposure:6,temperature:8,highlights:-24,grain:33,saturation:-12,
  curves:{RGB:[.065,.225,.55,.815,.965],R:[0,.19,.51,.815,1],G:[.015,.275,.53,.775,.98],B:[.028,.26,.475,.705,.925]},
  hsl:{Amarillo:[-10,16,11],Verde:[24,-10,5],Cian:[-20,-16,4],Azul:[-30,-44,22]},
 }},
 {id:'via-salitre',name:'Salitre',category:'Viaje',description:'Agua turquesa, pastos ocres y roca oscura',values:{
  contrast:18,sharpness:14,highlights:-16,grain:17,saturation:-23,
  curves:{RGB:[.035,.215,.5,.79,.96],R:[0,.24,.525,.775,1],G:[.02,.265,.505,.745,.99],B:[.02,.235,.47,.735,.985]},
  hsl:{Naranja:[0,11,3],Amarillo:[-30,-12,4],Verde:[-56,-47,-7],Cian:[-4,23,-4],Azul:[-53,6,4]},
 }},
] as const satisfies Preset[];
