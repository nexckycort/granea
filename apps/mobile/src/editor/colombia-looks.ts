import type {Preset} from './presets';

const gray:[number,number,number]=[0,-100,0];

/**
 * Looks named after light and places of Colombia. Curves hold the output at 0, 25, 50, 75 and 100 % of the input.
 * Colors hold hue, saturation and lightness. Red and orange move little, because skin lives there.
 */
export const colombiaLooks:Preset[]=[
 {id:'co-tatacoa',name:'Tatacoa',category:'Colombia',description:'Sol de desierto, tierra rojiza y cielo turquesa apagado',values:{
  temperature:8,highlights:-12,grain:8,
  curves:{RGB:[.03,.24,.53,.79,.98],R:[.01,.26,.52,.77,1],B:[.03,.24,.465,.7,.92]},
  hsl:{Naranja:[-1,-4,2],Amarillo:[-9,-6,2],Verde:[-22,-40,2],Cian:[0,-20,0],Azul:[-16,-32,3]},
 }},
 {id:'co-cafetal',name:'Cafetal',category:'Colombia',description:'Verdes hondos de montaña y luz tibia entre las hojas',values:{
  temperature:4,highlights:-10,grain:8,
  curves:{RGB:[.01,.2,.49,.77,.98],R:[0,.24,.51,.77,1],G:[.03,.26,.5,.75,.99],B:[.03,.24,.47,.71,.94]},
  hsl:{Naranja:[0,-4,0],Amarillo:[7,-20,-6],Verde:[15,-12,-26],Cian:[-8,-12,-14],Azul:[-12,-34,-6]},
 }},
 {id:'co-arrecife',name:'Arrecife',category:'Colombia',description:'Mar turquesa, arena clara y aire limpio',values:{
  exposure:3,highlights:-8,vibrance:8,
  curves:{RGB:[0,.26,.56,.82,1],R:[0,.215,.485,.76,1],G:[.01,.265,.51,.755,1],B:[.03,.275,.515,.75,.98]},
  hsl:{Naranja:[0,-6,4],Amarillo:[0,-14,8],Verde:[14,-6,4],Cian:[-2,50,14],Azul:[-27,30,10]},
 }},
 {id:'co-orquidea',name:'Orquídea',category:'Colombia',description:'Retrato de luz suave, piel luminosa y sombras malva',values:{
  highlights:-14,contrast:-4,
  curves:{RGB:[.05,.29,.56,.8,.98],R:[.02,.26,.51,.76,1],G:[0,.243,.492,.745,.985],B:[.035,.25,.495,.75,.98]},
  hsl:{Rojo:[0,-4,4],Naranja:[-2,-6,12],Amarillo:[-8,-20,8],Verde:[0,-46,6],Cian:[10,-30,6],Azul:[12,-30,10]},
 }},
 {id:'co-candelaria',name:'Candelaria',category:'Colombia',description:'Noche de faroles ámbar y sombras azul petróleo',values:{
  contrast:6,highlights:-14,shadows:8,vignette:16,grain:14,
  curves:{RGB:[.01,.2,.47,.76,.98],R:[0,.225,.5,.78,1],G:[.02,.245,.49,.74,.97],B:[.07,.245,.45,.67,.86]},
  hsl:{Rojo:[4,-10,0],Naranja:[2,-10,3],Amarillo:[-6,4,2],Verde:[26,-45,-12],Cian:[4,-6,-10],Azul:[-18,-14,-16],Violeta:[-20,-30,-8],Magenta:[0,-30,0]},
 }},
 {id:'co-salina',name:'Salina',category:'Colombia',description:'Blanco y negro de sal y roca, negros densos y grises de plata',values:{
  saturation:-100,temperature:30,contrast:8,highlights:-10,grain:14,
  curves:{RGB:[.01,.15,.5,.885,1],R:[0,.24,.498,.754,1],G:[.004,.252,.501,.751,.995],B:[.018,.267,.506,.745,.97]},
  // Without this, the color left over at a partial intensity would dirty the tones.
  hsl:{Rojo:gray,Naranja:gray,Amarillo:gray,Verde:gray,Cian:gray,Azul:gray,Violeta:gray,Magenta:gray},
 }},
];
