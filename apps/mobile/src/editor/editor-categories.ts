export type Panel='Filtros'|'Luz'|'Curvas'|'Color'|'HSL'|'Película'|'Fecha y texto'|'Detalles'|'Lente'|'Máscaras'|'Composición'|'Maquillaje'|'Ojos'|'Capas'|'Recortar'|'Perspectiva'|null;

export const categories:readonly {name:string;panels:readonly NonNullable<Panel>[]}[]=[
 {name:'Presets',panels:['Filtros']},
 {name:'Luz',panels:['Luz','Curvas']},
 {name:'Color',panels:['Color','HSL']},
 {name:'Película',panels:['Película','Fecha y texto']},
 {name:'Efectos',panels:['Detalles','Lente','Máscaras','Composición']},
 {name:'Retoque',panels:['Maquillaje','Ojos']},
 {name:'Capas',panels:['Capas']},
 {name:'Recorte',panels:['Recortar','Perspectiva']},
];

export function categoryOf(panel:Panel){
 if(!panel)return undefined;
 return categories.find(category=>category.panels.includes(panel));
}
