import {expect,test} from 'bun:test';
import {addPhotos,localItems,resize,gridBoard,redesign,space} from '../src/collage/designs';
import {annual,months,paintBackground,changePage,dimensions,onPage,ratios,template,templateBoard,templates} from '../src/collage/composition';
import {translators} from '../src/i18n/copy';

test('the templates of saved projects keep their position and geometry',()=>{
 expect(templates.slice(0,6)).toEqual(['Protagonista','Dos instantáneas','Cuatro instantáneas','Álbum','Editorial','Tira fotográfica']);
 const first=templates.slice(0,6).map((_,design)=>templateBoard(design,'4:5'));
 expect(first.map(board=>board.pages)).toEqual([1,1,1,1,1,1]);
 expect(first.map(board=>board.items.length)).toEqual([1,2,4,3,3,4]);
 expect(first.map(board=>board.items[0].frame)).toEqual([1,1,1,1,0,10]);
 const {x,y,width,height,angle}=first[3].items[1];
 expect([x/1080,y/1350,width/1080,height/1350].map(value=>+value.toFixed(6))).toEqual([.44,.27,.49,.45]);
 expect(angle).toBe(9);
});

test('every new template is translated and stays inside its pages, rotated corners included',()=>{
 expect(templates.length).toBeGreaterThanOrEqual(16);
 expect(new Set(templates).size).toBe(templates.length);
 templates.forEach((name,design)=>{
  if(name!=='Editorial')expect(translators.en(name)).not.toBe(name);
  for(const ratio of ratios.slice(0,4)){
   const board=templateBoard(design,ratio),[w,h]=dimensions[ratio];
   for(const item of board.items){
    const angle=Math.abs(item.angle)*Math.PI/180;
    // The first six are kept as they were, so only their unrotated frame is checked.
    const [halfWidth,halfHeight]=design<6?[item.width/2,item.height/2]:[
     (item.width*Math.cos(angle)+item.height*Math.sin(angle))/2,(item.width*Math.sin(angle)+item.height*Math.cos(angle))/2,
    ];
    const x=item.x+item.width/2,y=item.y+item.height/2,margin=1e-6;
    expect(x-halfWidth).toBeGreaterThanOrEqual(-margin);
    expect(y-halfHeight).toBeGreaterThanOrEqual(-margin);
    expect(x+halfWidth).toBeLessThanOrEqual(w*board.pages+margin);
    expect(y+halfHeight).toBeLessThanOrEqual(h+margin);
   }
   // An export asks for a photo on every page, so no page may start without a frame.
   for(let page=0;page<board.pages;page++)expect(board.items.some(item=>onPage(item,ratio,page))).toBe(true);
  }
 });
});

test('grids give 3:4 cells on a 3:4 page and never overlap',()=>{
 for(const name of ['Cuadrícula de cuatro','Cuadrícula de nueve']){
  const {items}=templateBoard(templates.indexOf(name),'3:4');
  for(const [i,a] of items.entries()){
   expect(a.width/a.height).toBeCloseTo(.75);
   for(const b of items.slice(i+1))expect(a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y).toBe(true);
  }
 }
});

test('carousels carry photos across every cut, and an added page never overlaps the one before it',()=>{
 for(const name of ['Panorámica','Recorrido','Instantáneas en ruta']){
  const design=templates.indexOf(name),board=templateBoard(design,'3:4');
  for(let cut=1;cut<board.pages;cut++)expect(board.items.some(item=>onPage(item,'3:4',cut-1)&&onPage(item,'3:4',cut))).toBe(true);
 }
 templates.forEach((_,design)=>{
  let board=templateBoard(design,'3:4');
  for(let i=0;i<5;i++){
   const page=board.pages,before=board.items.length;
   board=changePage(board,page-1,'add');
   const added=board.items.slice(before);
   expect(added.length).toBeGreaterThan(0);
   expect(added.every(item=>item.x>=page*1080-1e-6&&item.x+item.width<=(page+1)*1080+1e-6)).toBe(true);
  }
  expect(template(design,'3:4',board.pages).length).toBeGreaterThan(0);
 });
});

test('2026 mes a mes keeps a separate cover and four photos per month at every size',()=>{
 const board=templateBoard(annual,'4:5');
 const photos=Array.from({length:49},(_,i)=>({uri:String(i),preview:String(i),zoom:1,horizontal:0,vertical:0}));
 const filled=addPhotos(board,0,photos).next;
 expect(filled.spare).toEqual(photos.slice(48));
 expect(filled.pages).toBe(13);
 expect(filled.items.filter(p=>p.text).map(p=>p.text)).toEqual(['2026',...months]);
 for(const ratio of ratios){
  const next=resize(filled,ratio),[w,h]=dimensions[ratio];
  for(let page=1;page<=12;page++){
   const items=localItems(next,page);
   expect(items.map(p=>p.photo?.uri)).toEqual(photos.slice((page-1)*4,page*4).map(p=>p.uri));
   expect(items.map(p=>[p.x-(page*w),p.y])).toEqual([[0,0],[w/2,0],[0,h/2],[w/2,h/2]]);
   for(const p of items){
    expect(p.width).toBe(w/2);
    expect(p.height).toBe(h/2);
   }
  }
 }
});

test('adding after December keeps the four slots without repeating the month or its photos',()=>{
 const board=templateBoard(annual,'4:5');
 const added=changePage(board,12,'add');
 expect(added.pages).toBe(14);
 expect(added.layouts?.[13]).toEqual(board.layouts?.[12]);
 expect(localItems(added,13)).toHaveLength(4);
 expect(added.items.filter(p=>p.text)).toHaveLength(13);
 expect(localItems(added,13).every(p=>!p.photo)).toBe(true);
});

test('adding repeats the actual last grid, spacing and local paper after redesign',()=>{
 const grid=space(gridBoard(4,'4:5'),0,{design:2,gap:12,margin:20});
 const mixed=redesign(templateBoard(annual,'4:5'),12,grid);
 const photo={uri:'photo',preview:'preview',zoom:1,horizontal:0,vertical:0};
 const board=paintBackground(addPhotos(mixed,12,[photo],mixed.items.findIndex(p=>p===localItems(mixed,12)[0])).next,12,{color:'#123456'},false);
 const next=changePage(board,12,'add');
 expect(next.layouts?.[13]).toEqual({design:2,gap:12,margin:20});
 expect(next.overrides?.[13]).toEqual({color:'#123456'});
 expect(localItems(next,13)).toEqual(localItems(board,12).map(p=>({...p,x:p.x+1080,photo:undefined,locked:false})));
 expect(next.items.filter(p=>p.photo)).toHaveLength(1);
 expect(changePage(next,13,'add').pages).toBe(15);
});

test('adding repeats custom free collage frames while duplicating also keeps the photos',()=>{
 const board=templateBoard(3,'4:5');
 const frame=board.items[0];
 board.items[0]={...frame,angle:7,frame:3,photo:{uri:'source',preview:'preview',zoom:1,horizontal:0,vertical:0}};
 const next=changePage(board,0,'add');
 expect(localItems(next,1)).toHaveLength(3);
 expect(localItems(next,1)[0]).toMatchObject({angle:7,frame:3,x:frame.x+1080});
 expect(localItems(next,1)[0].photo).toBeUndefined();
 expect(localItems(changePage(board,0,'copy'),1)[0].photo).toEqual(board.items[0].photo);
});

test('the swipe strip snaps, cancels and reveals the add button on the last page',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/page-scroll.mjs']);
 expect(result.stderr.toString()).toBe('');
 expect(result.exitCode).toBe(0);
});
