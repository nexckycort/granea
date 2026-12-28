import type {Preset} from './presets';

// Calibrated on sRGB pairs at full strength. The same curves run in the finder and editor.
export const neutralPortrait={
 id:'G6',name:'G6 / NEUTRAL PORTRAIT',category:'G',description:'Retrato neutro con colores luminosos',values:{
  exposure:1.36,contrast:-.41,highlights:18.99,shadows:-3.88,temperature:-.83,tint:-1.83,vibrance:72.13,saturation:5.8,
  luminanceCurve:[0,.2333,.4921,.7473,1],
  curves:{R:[.0001,.1973,.5578,.822,.9632],G:[.0186,.2669,.5629,.7869,.9448],B:[.0386,.2806,.5885,.8003,.9462]},
  hsl:{Rojo:[8.27,-25.81,-12.26],Naranja:[-5.2,11.71,3.79],Amarillo:[1.53,-14.14,-5.34],Verde:[13.85,-18.37,-12.21],Cian:[-.22,-4.11,-8.09],Azul:[4.66,2.14,-6.11]},
 },
} as const satisfies Preset;

export const coast={
 id:'L9',name:'L9 / Coast',category:'L',description:'Cielo azul claro y verdes oliva con sombras profundas',values:{
  exposure:10.71,contrast:-28.67,highlights:-1.06,shadows:-48.92,temperature:-10.18,tint:6.23,vibrance:99.97,saturation:-74.11,
  curves:{R:[.0169,.2761,.5686,.8357,.9886],G:[.0149,.2306,.5411,.8455,.9917],B:[0,.1678,.4981,.8547,1]},
  hsl:{Rojo:[2.57,-2.44,-2.32],Naranja:[-.02,20.09,-5.63],Amarillo:[.64,32.03,-7.38],Verde:[-13.28,1.64,-5.75],Cian:[5.33,32.95,-1.67],Azul:[.98,92.31,-15.22]},
 },
} as const satisfies Preset;

export const coolPortrait={
 id:'G4',name:'G4 / COOL PORTRAIT',category:'G',description:'Retrato frío con una dominante azul',values:{
  exposure:10.62,contrast:-59.21,highlights:8.78,shadows:-81.13,temperature:-30.73,tint:-10.56,vibrance:100,saturation:1.49,
  curves:{R:[.0198,.3979,.709,.9528,1],G:[.0011,.3086,.6073,.9021,1],B:[.0217,.2542,.5418,.8,.9796]},
  hsl:{Rojo:[.68,-30.09,-.61],Naranja:[4.18,-4.53,-8.49],Amarillo:[4.36,-26.08,-1.92],Verde:[68.96,-1.37,-21.68],Cian:[11.77,100,-4.94],Azul:[-8.5,63.89,-19.3]},
 },
} as const satisfies Preset;

export const chromatic={
 id:'C7',name:'C7 / Chromatic',category:'C',description:'Primarios vivos y sombras frías',values:{
  exposure:-2.36,contrast:13.33,highlights:-18.74,shadows:-17.26,temperature:-31.11,tint:2.0,vibrance:-77.36,saturation:96.0,
  curves:{R:[0.077,0.2379,0.5709,0.804,0.9699],G:[0.0844,0.2799,0.5406,0.7971,0.9652],B:[0.0806,0.2287,0.4957,0.7301,0.9177]},
  hsl:{Rojo:[3.29,-16.19,2.82],Naranja:[-4.56,-4.07,10.0],Amarillo:[-21.57,-11.82,6.22],Verde:[1.26,-89.78,-2.72],Cian:[4.68,-16.05,-6.06],Azul:[-4.72,-36.63,-2.03]},
 },
} as const satisfies Preset;

export const chromaticEight={
 id:'C8',name:'C8 / Chromatic',category:'C',description:'Primarios saturados y neutros suaves',values:{
  exposure:-6.04,contrast:12.17,highlights:17.56,shadows:36.48,temperature:-13.94,tint:-27.4,vibrance:4.26,saturation:-12.99,
  curves:{R:[0.04,0.1965,0.5657,0.7785,0.9928],G:[0.0,0.2048,0.5428,0.7568,0.8761],B:[0.0059,0.2091,0.5347,0.7316,0.867]},
  hsl:{Rojo:[4.76,-8.87,-8.36],Naranja:[-6.49,-19.98,20.3],Amarillo:[-8.33,-39.57,-10.48],Verde:[50.66,34.67,-29.93],Cian:[-1.75,48.75,-28.55],Azul:[-23.8,-8.19,-99.0]},
 },
} as const satisfies Preset;

export const warmPortrait={
 id:'G8',name:'G8 / WARM PORTRAIT',category:'G',description:'Retrato dorado con color vivo',values:{
  exposure:-10.65,contrast:23.9,highlights:25.08,shadows:41.14,temperature:8.86,tint:-6.5,vibrance:45.59,saturation:-42.95,
  curves:{R:[0.0058,0.2454,0.64,0.8589,0.9836],G:[0.0,0.2261,0.5744,0.81,0.97],B:[0.0,0.1889,0.5128,0.6961,0.9194]},
  hsl:{Rojo:[-0.11,-25.88,-5.77],Naranja:[-3.99,16.28,8.02],Amarillo:[-7.4,-7.09,-0.6],Verde:[0.03,-10.89,2.75],Cian:[-7.1,98.8,-28.54],Azul:[-13.15,100.0,-13.88]},
 },
} as const satisfies Preset;
