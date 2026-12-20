import type {EffectId} from './layers';

type LayerPreset = [name:string, ...settings:[EffectId,number][]];

export const layerPresets:LayerPreset[] = [
 ['Golden Hour',['temperature',27],['highlights',-17],['vibrance',18]],
 ['Soft Portrait',['contrast',-14],['temperature',8],['highlights',-12]],
 ['Coastal Film',['temperature',-13],['tint',-8],['fade',12],['grain',10]],
 ['Night Drive',['exposure',-10],['temperature',-21],['contrast',28],['vignette',38]],
 ['Warm Analog',['temperature',19],['saturation',-13],['grain',21]],
 ['Street 400',['contrast',23],['shadows',8],['grain',30]],
 ['Silver Mono',['monochrome',100],['contrast',20],['grain',12]],
 ['Matte Studio',['fade',30],['saturation',-14],['highlights',-13]],
 ['Desert Fade',['temperature',22],['tint',9],['fade',20]],
 ['Cinematic Teal',['duotone',25],['temperature',-13],['contrast',17]],
 ['Soft Flash',['exposure',12],['highlights',-22],['contrast',-10]],
 ['Vintage Bloom',['highlights',21],['fade',21],['grain',15],['temperature',12]],
 ['Natural Skin',['shadows',9],['tint',4],['vibrance',7]],
 ['City Chrome',['saturation',-17],['contrast',24],['temperature',-8]],
 ['Pastel Daylight',['exposure',8],['contrast',-20],['saturation',-16]],
];
