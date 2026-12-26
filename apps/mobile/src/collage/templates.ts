export type TemplateSpec={
 name:string;
 /** Pages of a carousel. Positions keep growing to the right, so a photo from .7 to 1.3 crosses the first cut. */
 pages?:number;
 frame:number;
 /** x, y, width, height and rotation, in fractions of one page. */
 prints:readonly (readonly [x:number,y:number,width:number,height:number,angle?:number])[];
};

const cells=(columns:number,rows:number,page=0,margin=.04,gap=.02)=>{
 const width=(1-2*margin-(columns-1)*gap)/columns,height=(1-2*margin-(rows-1)*gap)/rows;
 return Array.from({length:columns*rows},(_,i)=>[
  page+margin+i%columns*(width+gap),margin+Math.floor(i/columns)*(height+gap),width,height,
 ] as const);
};

/** Saved boards store the position of their template in this list, so new ones go at the end. */
export const templateSpecs:readonly TemplateSpec[]=[
 {name:'Protagonista',frame:1,prints:[[.13,.12,.74,.76]]},
 {name:'Dos instantáneas',frame:1,prints:[[.07,.09,.58,.57,-7],[.37,.38,.56,.55,8]]},
 {name:'Cuatro instantáneas',frame:1,prints:[[.06,.05,.43,.44],[.51,.05,.43,.44],[.06,.51,.43,.44],[.51,.51,.43,.44]]},
 {name:'Álbum',frame:1,prints:[[.09,.08,.55,.46,-8],[.44,.27,.49,.45,9],[.12,.51,.54,.42,-4]]},
 {name:'Editorial',frame:0,prints:[[.06,.08,.54,.65],[.63,.08,.31,.31],[.63,.42,.31,.48]]},
 {name:'Tira fotográfica',frame:10,prints:Array.from({length:4},(_,i)=>[.29,.04+i*.23,.42,.22] as const)},
 // Equal fractions of the width and the height keep every cell at the ratio of the page.
 {name:'Cuadrícula de cuatro',frame:0,prints:cells(2,2)},
 {name:'Cuadrícula de nueve',frame:0,prints:cells(3,3)},
 {name:'Tres franjas',frame:0,prints:cells(1,3,0,.06,.02)},
 {name:'Margen amplio',frame:0,prints:[[.2,.2,.6,.6]]},
 {name:'Página de revista',frame:0,prints:[[.1,.08,.62,.56],[.5,.68,.4,.24]]},
 {name:'Columna y detalles',frame:0,prints:[[.1,.14,.46,.72],[.62,.14,.28,.28],[.62,.58,.28,.28]]},
 {name:'Panorámica',pages:2,frame:0,prints:[[.1,.22,1.8,.56]]},
 {name:'Recorrido',pages:3,frame:0,prints:[
  [.1,.1,.48,.5],[.68,.48,.64,.42],[1.1,.1,.5,.32],[1.4,.6,.48,.3],[1.68,.1,.64,.42],[2.42,.32,.48,.58],
 ]},
 {name:'Resumen del mes',pages:4,frame:0,prints:[
  [0,0,1,1],...cells(2,2,1),[2.2,.2,.6,.6],...cells(1,2,3,.08,.02),
 ]},
 {name:'Instantáneas en ruta',pages:3,frame:1,prints:[
  [.12,.1,.56,.46,-5],[.72,.46,.56,.46,4],[1.24,.08,.54,.44,-3],[1.74,.46,.56,.46,5],[2.3,.12,.56,.46,-4],
 ]},
 {name:'2026 Recap',frame:1,pages:3,prints:Array.from({length:12},(_,i)=>[
  .055+i%6*.5,.052+Math.floor(i/6)*.5,.39,.396,[-3,2,-1,3,-2,1,2,-2,3,-1,2,-3][i],
 ] as const)},
 {name:'2026 mes a mes',pages:13,frame:0,prints:Array.from({length:12},(_,i)=>cells(2,2,i+1,0,0)).flat()},
 {name:'Horizonte doble',pages:2,frame:0,prints:[[0,0,2,1]]},
 {name:'Horizonte triple',pages:3,frame:0,prints:[[0,0,3,1]]},
 {name:'Diario de viaje',pages:3,frame:7,prints:[
  [.06,.09,.59,.65,-4],[.59,.48,.74,.43,4],[1.23,.08,.51,.51,-3],
  [1.71,.32,.6,.58,5],[2.36,.07,.55,.44,2],[2.46,.54,.42,.38,-4],
 ]},
 {name:'Entre escenas',pages:3,frame:0,prints:[
  [0,0,.68,1],[.68,0,.64,.5],[.68,.5,.64,.5],[1.32,0,1.08,1],[2.4,0,.6,1],
 ]},
];
