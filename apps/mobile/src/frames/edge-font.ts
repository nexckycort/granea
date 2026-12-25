/**
 * Letters for the edge of the film, drawn for Granea as single strokes on a grid 4 wide and 6 high. A pair of digits is
 * a point, a space joins two points and a bar lifts the pen. Strokes need no font file, so every view of a photo can
 * draw them at once.
 */
const glyphs:Record<string,string>={
 A:'06 02 20 42 46|04 44',B:'03 00 30 41 42 33 03 06 36 45 44 33',C:'41 30 10 01 05 16 36 45',D:'00 30 41 45 36 06 00',
 E:'40 00 06 46|03 33',F:'40 00 06|03 33',G:'41 30 10 01 05 16 36 45 43 23',H:'00 06|40 46|03 43',I:'10 30|20 26|16 36',
 J:'40 45 36 16 05',K:'00 06|40 03 46',L:'00 06 46',M:'06 00 23 40 46',N:'06 00 46 40',O:'10 30 41 45 36 16 05 01 10',
 P:'06 00 30 41 42 33 03',Q:'10 30 41 45 36 16 05 01 10|24 46',R:'06 00 30 41 42 33 03|23 46',S:'41 30 10 01 02 13 33 44 45 36 16 05',
 T:'00 40|20 26',U:'00 05 16 36 45 40',V:'00 26 40',W:'00 16 22 36 40',X:'00 46|40 06',Y:'00 23 40|23 26',Z:'00 40 06 46',
 0:'10 30 41 45 36 16 05 01 10',1:'11 20 26|16 36',2:'01 10 30 41 42 06 46',3:'01 10 30 41 42 33 44 45 36 16 05|13 33',4:'36 30 04 44',
 5:'40 00 02 32 43 45 36 16 05',6:'41 30 10 01 05 16 36 45 44 33 03',7:'00 40 16',8:'13 02 01 10 30 41 42 33 13 04 05 16 36 45 44 33',
 9:'05 16 36 45 41 30 10 01 02 13 43','-':'13 33','+':'03 43|21 25','.':'26 26',',':'25 16',':':'22 22|25 25','/':'06 40','·':'23 23',"'":'20 21',
 '(':'30 21 25 36',')':'10 21 25 16','&':'46 11 20 31 04 05 16 26 44','#':'10 16|30 36|02 42|04 44','!':'20 24|26 26','?':'01 10 30 41 42 23 24|26 26',
 '▸':'11 43 15 11|12 33|14 33|13 43','|':'20 26',
};
type Point=readonly [x:number,y:number];
export type Stroke=readonly [from:Point,to:Point];

const accents:Record<string,readonly (readonly Point[])[]>={
 '\u0301':[[[1.7,-1],[2.7,-1.9]]],'\u0300':[[[2.3,-1],[1.3,-1.9]]],'\u0302':[[[1,-1],[2,-1.9],[3,-1]]],
 '\u0303':[[[.6,-1.1],[1.5,-1.7],[2.5,-1.1],[3.4,-1.7]]],'\u0308':[[[1.1,-1.4],[1.1,-1.4]],[[2.9,-1.4],[2.9,-1.4]]],
};
export const glyphHeight=6;
const advance=5.7;

const strokesOf=(lines:readonly (readonly Point[])[])=>lines.flatMap(points=>points.slice(1).map((to,index):Stroke=>[points[index]!,to]));
const drawn=new Map(Object.entries(glyphs).map(([letter,path])=>[letter,strokesOf(path.split('|').map(line=>line.split(' ').map((point):Point=>[Number(point[0]),Number(point[1])])))]));

/** Longest text that fits beside the frame numbers of a short strip. */
export const labelLimit=20;
/** Capitals that the edge can print. Anything else becomes a space. */
export function edgeText(text:string){
 return Array.from(text.normalize('NFD').toUpperCase()).map(letter=>drawn.has(letter)||accents[letter]?letter:' ').join('').replace(/\s+/g,' ').trim();
}

/** Strokes of a text that starts at zero, with its width. */
export function writeText(text:string){
 const strokes:Stroke[]=[];
 let x=-advance;
 for(const letter of edgeText(text)){
  const accent=accents[letter];
  if(!accent)x+=advance;
  for(const [from,to] of accent?strokesOf(accent):drawn.get(letter)??[])strokes.push([[from[0]+x,from[1]],[to[0]+x,to[1]]]);
 }
 return {strokes,width:Math.max(0,x+4)};
}
