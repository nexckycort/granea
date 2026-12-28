import type {Preset} from './presets';

export const tropicalLooks=[
 {id:'tr-brisa',name:'Brisa',category:'Tropical',description:'Arena dorada y cielos azul petróleo con grano suave',values:{
  temperature:9,highlights:-18,grain:15,saturation:-8,
  curves:{RGB:[.025,.21,.49,.765,.965],R:[0,.235,.515,.78,1],G:[.015,.26,.51,.75,.985],B:[.025,.245,.455,.685,.91]},
  hsl:{Naranja:[1,6,3],Amarillo:[-12,-12,3],Verde:[-18,-32,-12],Cian:[0,-18,-10],Azul:[-34,-29,-15]},
 }},
 {id:'tr-palma',name:'Palma',category:'Tropical',description:'Verdes oliva, sombras densas y luz de tarde',values:{
  temperature:12,highlights:-13,grain:11,
  curves:{RGB:[.012,.17,.475,.805,.985],R:[0,.26,.52,.775,1],G:[.012,.255,.505,.76,.99],B:[.01,.21,.445,.705,.945]},
  hsl:{Naranja:[0,-6,6],Amarillo:[-4,12,4],Verde:[-32,-8,-20],Cian:[-8,-26,-5],Azul:[-18,-40,0]},
 }},
 {id:'tr-muelle',name:'Muelle',category:'Tropical',description:'Turquesas intensos, madera cálida y blancos crema',values:{
  highlights:-10,grain:13,contrast:9,
  curves:{RGB:[.015,.19,.51,.79,.97],R:[0,.205,.48,.78,1],G:[.02,.27,.515,.76,.985],B:[.035,.28,.49,.7,.925]},
  hsl:{Naranja:[-3,8,2],Amarillo:[-14,-24,0],Verde:[-10,-36,-8],Cian:[8,27,-9],Azul:[-38,9,-12]},
 }},
 {id:'tr-sol',name:'Sol',category:'Tropical',description:'Piel luminosa y colores vivos bajo el sol',values:{
  temperature:6,exposure:4,highlights:-16,vibrance:14,grain:9,
  curves:{RGB:[.02,.205,.535,.845,.99],R:[0,.26,.53,.785,1],B:[.01,.235,.475,.745,.965]},
  hsl:{Rojo:[2,-5,4],Naranja:[-2,-9,9],Amarillo:[2,8,5],Verde:[-17,15,-8],Azul:[-9,12,3]},
 }},
] as const satisfies Preset[];
