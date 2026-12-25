import {lettering,printBand,printDensity,printReach} from './edge-print';
import {films,notches,perforation,photoShare,sheetCorner,sidewaysRange,type FilmKind} from './film-geometry';

const float=(value:number)=>{
 const text=String(Math.round(value*1e6)/1e6);
 return text.includes('.')?text:text+'.';
};
const pair=(x:number,y:number)=>`float2(${float(x)},${float(y)})`;

/** Distances are in millimetres, and \`px\` is the size of an output pixel, so edges are one pixel soft at any size. */
export const filmDeclarations=`
float filmCover(float gap,float px){return clamp(.5-gap/px,0.,1.);}
float filmBox(float2 q,float2 reach,float corner){
 float2 e=abs(q)-reach+corner;
 return length(max(e,0.))+min(max(e.x,e.y),0.)-corner;
}
`;
export const printDeclaration=`uniform shader edgePrint;
// The part of the pixel that a stroke covers. Small copies fade the text out instead of leaving noise.
float edgeInk(float2 at,float2 film,float weight,float px){
 bool top=at.y<film.y*.5;
 float4 stored=edgePrint.eval(float2(at.x,top?at.y:at.y-film.y+${float(printBand)})*${float(printDensity)});
 float near=top?stored.r:stored.g;
 float d=(1.-near)*${float(printReach)};
 float covered=(min(d+px*.5,weight)-max(d-px*.5,-weight))/px;
 return clamp(covered,0.,1.)*min(1.,near*8.)*clamp(2.-px/${float(printReach)},0.,1.);
}
`;

const openings:Record<FilmKind,string>={
 'film-135':`float2 hole=float2(mod(middle.x,${float(perforation.pitch)})-${float(perforation.pitch/2)},
    film.y*.5-abs(middle.y)-${float(perforation.margin+perforation.across/2)});
   open=filmCover(filmBox(hole,${pair(perforation.along/2,perforation.across/2)},${float(perforation.corner)}),px);`,
 'film-120':'',
 'film-4x5':`open=1.-filmCover(filmBox(middle,film*.5,${float(sheetCorner)}),px);
   ${notches.map(({at:position,width,depth})=>`open=max(open,filmCover(filmBox(at-${pair(0,position)},${pair(depth,width/2)},${float(Math.min(depth,width/2)*.9)}),px));`).join('\n   ')}`,
};

/**
 * Lays the photo on film. \`uv\` counts over the output, \`c\` is already the photo at its place on the film, and nothing
 * of the photo is covered. Holes show the light table behind the film.
 */
export const filmCode=(film:FilmKind,printed:boolean)=>`bool turned=layerSize.y>layerSize.x;
   ${film==='film-120'?`float shape=max(layerSize.x,layerSize.y)/min(layerSize.x,layerSize.y);
   if(shape>${float(sidewaysRange[0])}&&shape<${float(sidewaysRange[1])})turned=!turned;`:''}
   float2 sides=turned?layerSize.yx:layerSize;
   float px=${float(films[film].width)}/sides.y;
   float2 film=sides*px;
   float2 at=(turned?float2(uv.y,1.-uv.x):uv)*film;
   float2 middle=at-film*.5;
   float open=0.;
   ${openings[film]}
   float3 base=float3(.052,.045,.040);
   ${printed?`base=mix(base,float3(1.,.70,.27),edgeInk(at,film,${float(lettering[film].weight)},px)*op.z*.94);`:''}
   base=mix(base,float3(.945,.935,.910),open);
   float photo=filmCover(filmBox(middle,film*${float(photoShare(film)/2)},0.),px);
   float whole=mix(1.,alpha,photo);
   c=mix(base,c*alpha,photo)/max(whole,.0001);
   alpha=whole;`;
