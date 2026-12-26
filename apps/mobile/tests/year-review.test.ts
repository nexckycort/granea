import {expect,test} from 'bun:test';
import {translators} from '../src/i18n/copy';
import {freshEdit,type Photo} from '../src/editor/model';
import {categories,collections} from '../src/memories/groups';
import {arrange,pageLayout,pageWidth,yearFormats,yearPageHeight} from '../src/memories/year-layout';
import {maxPicks,monthCounts,photosPerPage,removePhoto,replacements,selectYear,suggestedYear,swapPhoto,yearPages,yearToReview} from '../src/memories/year-review';
import {yearWords} from '../src/memories/year-words';

const now=new Date(2026,6,1);
function photo(id:string,taken:Date|null,extra:Partial<Photo>={}):Photo{
 return {id,name:id,uri:id,preview:id,width:900,height:600,created:now.getTime(),takenAt:taken&&taken.getTime(),favorite:false,edit:freshEdit(),history:[],...extra};
}
const many=(count:number,at=(index:number)=>new Date(2025,index%12,1+index%28,index%24,index%60))=>Array.from({length:count},(_,index)=>photo('p'+String(index).padStart(5,'0'),at(index)));
const months=(ids:readonly string[],photos:Photo[])=>ids.map(id=>new Date(photos.find(item=>item.id===id)!.takenAt!).getMonth());

test('memories group by capture date and fall back to the import date',()=>{
 const photos=[photo('old',new Date(2019,11,31,23,59)),photo('new',new Date(2020,0,1)),photo('undated',null),photo('unchecked',new Date(2020,5,1),{takenAt:undefined})];
 expect(collections(photos,'Tu año',now).map(group=>[group.id,group.photos.map(item=>item.id)])).toEqual([['2026',['undated','unchecked']],['2020',['new']],['2019',['old']]]);
 expect(collections(photos,'Por mes',now).map(group=>group.id)).toEqual(['2026-07','2020-01','2019-12']);
 expect(collections([photo('a',new Date(2025,6,9))],'Hace un año',now)).toHaveLength(1);
});

test('in January and February the review opens on the previous year',()=>{
 expect(yearToReview(['2026','2025'],new Date(2026,0,3))).toBe('2025');
 expect(yearToReview(['2026','2025'],now)).toBe('2026');
 expect(yearToReview(['2026','2023'],new Date(2026,0,3))).toBe('2026');
 expect(yearToReview([],now)).toBeUndefined();
});

test('the selection is the same for the same photos in any order',()=>{
 const photos=many(5000);
 const first=selectYear(photos);
 expect(selectYear([...photos].reverse())).toEqual(first);
 expect(first.picks).toHaveLength(maxPicks);
 expect(new Set(first.picks).size).toBe(maxPicks);
 const each=months(first.picks,photos).reduce<number[]>((counts,month)=>{counts[month]=(counts[month]??0)+1;return counts;},[]);
 expect(each).toEqual(Array.from({length:12},()=>3));
 expect(first.picks).toContain(first.cover!);
});

test('favorites go first, then edited photos, and versions of a photo compete for one place',()=>{
 const photos=many(300,index=>new Date(2025,index%12,1+index%28));
 for(const index of [120,132,144,37])photos[index]!.favorite=true;
 photos[50]!.history=[{name:'a',edit:freshEdit(),time:1},{name:'b',edit:freshEdit(),time:2}];
 const selection=selectYear(photos);
 for(const index of [120,132,144,37,50])expect(selection.picks).toContain(photos[index]!.id);
 expect(photos.find(item=>item.id===selection.cover)?.favorite).toBe(true);
 const taken=new Date(2025,2,2);
 const versions=[photo('one',taken,{uri:'same'}),photo('two',taken,{uri:'same',favorite:true}),photo('three',taken,{uri:'same'})];
 expect(selectYear(versions).picks).toEqual(['two']);
});

test('a busy month does not push out quiet ones, and few photos are all shown',()=>{
 const photos=[...many(900,index=>new Date(2025,7,1+index%28,index%24)),photo('march',new Date(2025,2,3))];
 const selection=selectYear(photos);
 expect(selection.picks).toContain('march');
 expect(selection.picks).toHaveLength(3*photosPerPage+1);
 const few=many(3);
 expect(selectYear(few).picks).toEqual(few.map(item=>item.id));
 expect(yearPages(few,selectYear(few)).map(page=>page.kind)).toEqual(['cover','month','month','month','closing']);
 expect(selectYear([])).toEqual({picks:[]});
 expect(yearPages([],{picks:[]}).map(page=>page.kind)).toEqual(['cover','closing']);
});

test('photos can be swapped and removed without touching the rest',()=>{
 const photos=many(240);
 const selection=selectYear(photos);
 const id=selection.picks[0]!,target=photos.find(item=>item.id===id);
 const options=replacements(photos,selection,'pick',target);
 expect(options).toHaveLength(20-3);
 expect(options.every(item=>!selection.picks.includes(item.id)&&new Date(item.takenAt!).getMonth()===0)).toBe(true);
 const swapped=swapPhoto(selection,'pick',id,options[0]!.id);
 expect(swapped.picks).toHaveLength(maxPicks);
 expect(swapped.picks).not.toContain(id);
 expect(swapPhoto(selection,'pick',id,selection.picks[1]!)).toBe(selection);
 expect(swapPhoto(selection,'cover',selection.cover!,id)).toEqual({...selection,cover:id});
 expect(replacements(photos,selection,'cover',target)).toHaveLength(239);
 let empty=selection;
 for(const pick of selection.picks.slice(0,3))empty=removePhoto(empty,'pick',pick);
 expect(yearPages(photos,empty).filter(page=>page.kind==='month').map(page=>page.month)).toEqual([1,2,3,4,5,6,7,8,9,10,11]);
 expect(removePhoto(selection,'cover','x')).toEqual({picks:selection.picks});
 // A photo deleted from the library simply leaves its page.
 expect(yearPages(photos.filter(item=>item.id!==id),selection).flatMap(page=>page.kind==='month'?page.photos:[])).toHaveLength(maxPicks-1);
});

test('photos keep the proportions, never overlap and stay inside the box',()=>{
 const box={x:72,y:300,width:936,height:1100};
 for(const aspects of [[1.5],[.2],[6],[1.5,.66],[.66,.66,.66],[1.5,1.5,1.5,1.5],[.5,3,1,.75],[8,8,.1,1]]){
  const cells=arrange(aspects,box);
  expect(cells).toHaveLength(aspects.length);
  cells.forEach((cell,index)=>{
   expect(cell.width/cell.height).toBeCloseTo(aspects[index]!,5);
   expect(cell.x).toBeGreaterThanOrEqual(box.x-.01);expect(cell.y).toBeGreaterThanOrEqual(box.y-.01);
   expect(cell.x+cell.width).toBeLessThanOrEqual(box.x+box.width+.01);expect(cell.y+cell.height).toBeLessThanOrEqual(box.y+box.height+.01);
   for(const other of cells.slice(index+1))expect(cell.x+cell.width<=other.x+.01||other.x+other.width<=cell.x+.01||cell.y+cell.height<=other.y+.01||other.y+other.height<=cell.y+.01).toBe(true);
  });
 }
 expect(arrange([],box)).toEqual([]);
 // Three portraits fill more paper as one tall photo beside two than in rows.
 const [tall,...side]=arrange([.8,.8,.8],box);
 expect(side.every(cell=>cell.x>tall!.x+tall!.width&&cell.width<tall!.width)).toBe(true);
});

test('every page fits both formats in both languages, with few photos and with thousands',()=>{
 for(const photos of [[],many(1),many(2),many(7),many(3000),many(40,index=>new Date(2025,4,1+index%28))]){
  for(const item of photos.slice(0,20)){item.favorite=true;item.edit.rotation=item.id.endsWith('1')?90:0;}
  const counts=monthCounts(photos),pages=yearPages(photos,selectYear(photos));
  expect(pages.length).toBeLessThanOrEqual(14);
  for(const format of yearFormats)for(const language of ['es','en'] as const){
   const words=yearWords('2025',photos,counts,language,translators[language],now);
   const layouts=pages.map((page,index)=>pageLayout(page,index,format,words,counts));
   expect(new Set(layouts.map(page=>page.key)).size).toBe(layouts.length);
   for(const {height,texts,shapes,photos:prints,label} of layouts){
    expect(height).toBe(yearPageHeight(format));
    expect(label.length).toBeGreaterThan(4);
    for(const {y,size} of texts){expect(y).toBeLessThan(height);expect(y-size).toBeGreaterThanOrEqual(0);}
    for(const box of [...shapes,...prints]){
     expect(box.width).toBeGreaterThan(0);expect(box.height).toBeGreaterThan(0);
     expect(box.x).toBeGreaterThanOrEqual(0);expect(box.y).toBeGreaterThanOrEqual(0);
     expect(box.x+box.width).toBeLessThanOrEqual(pageWidth+.01);expect(box.y+box.height).toBeLessThanOrEqual(height+.01);
    }
    for(const print of prints)expect(print.width/print.height).toBeCloseTo(print.photo.edit.rotation===90?2/3:1.5,5);
   }
  }
 }
});

test('the closing page tells a finished year from the current one',()=>{
 const photos=many(5,()=>new Date(2025,7,3));
 photos[0]!.favorite=true;
 const words=(year:string)=>yearWords(year,photos,monthCounts(photos),'es',translators.es,now);
 expect(words('2025')).toMatchObject({closing:'Así fue tu año',summary:'5 fotos · 1 mes',stats:['5 fotos · 1 mes','1 foto favorita']});
 expect(words('2026').closing).toBe('Tu año hasta hoy');
 const even=many(12);
 expect(yearWords('2025',even,monthCounts(even),'es',translators.es,now).stats).toEqual(['12 fotos · 12 meses']);
 expect(yearWords('2025',[...even,photos[0]!],monthCounts([...even,photos[0]!]),'es',translators.es,now).stats[1]).toBe('Más fotos en agosto');
 expect(words('2025').month(7)).toBe('agosto');
});

test('the suggested year comes from the groups on screen, without grouping the library again',()=>{
 const library=[
  photo('a',new Date(2026,0,2)),photo('b',new Date(2025,11,30)),photo('c',new Date(2025,11,1)),photo('d',new Date(2025,2,9)),
  photo('e',new Date(2023,5,5)),photo('undated',null),photo('sample',new Date(2024,4,4),{sample:true}),photo('broken',null,{takenAt:Number.NaN,created:Number.NaN}),
 ];
 const libraries=[library,library.slice(1),library.filter(item=>item.id!=='b'&&item.id!=='c'&&item.id!=='d'),[library[6]!],[]];
 for(const photos of libraries)for(const today of [now,new Date(2026,0,3),new Date(2026,1,28),new Date(2027,0,1),new Date(2024,0,1)]){
  const expected=yearToReview(collections(photos,'Tu año',today).map(group=>group.id),today);
  expect(suggestedYear(collections(photos,'Por mes',today),'Por mes',today)).toBe(expected);
  expect(suggestedYear(collections(photos,'Tu año',today),'Tu año',today)).toBe(expected);
 }
 // Reading a photo here would be the second pass this avoids.
 const sealed=(id:string)=>({id,get photos():Photo[]{throw new Error('photos read');}});
 expect(suggestedYear(['2026-01','2025-12','2025-03'].map(sealed),'Por mes',new Date(2026,0,3))).toBe('2025');
 expect(suggestedYear(['2026','2025'].map(sealed),'Tu año',new Date(2026,0,3))).toBe('2025');
 for(const category of categories)if(category!=='Por mes'&&category!=='Tu año')expect(suggestedYear([sealed('2026-01')],category,now)).toBeUndefined();
});
