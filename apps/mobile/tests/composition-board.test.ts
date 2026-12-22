import {expect,test} from 'bun:test';
import {arrange,changePage,dimensions,grids,onPage,ratios,reframe,styles,template,templates,windowBox,type Board} from '../src/collage/composition';

test('every grid partitions the page exactly once with one cell per photo',()=>{
 for(let n=2;n<=24;n++)for(const cells of grids(n)){
  expect(cells.length).toBe(n);
  expect(cells.reduce((a,b)=>a+b.width*b.height,0)).toBeCloseTo(1);
  cells.forEach((b,i)=>{
   expect(cells.slice(i+1).some(c=>Math.min(b.x+b.width,c.x+c.width)-Math.max(b.x,c.x)>1e-8&&Math.min(b.y+b.height,c.y+c.height)-Math.max(b.y,c.y)>1e-8)).toBe(false);
  });
 }
});
test('layout keeps all photos and outer margin across ratios and spacing',()=>{
 for(const ratio of ratios){
  const [w,h]=dimensions[ratio];
  const items=Array.from({length:7},(_,i)=>({...template(0,ratio)[0],frame:0,photo:{uri:String(i),preview:'',zoom:1,horizontal:0,vertical:0}}));
  grids(7).forEach((_,design)=>{
   const board=arrange({items,ratio,design,gap:32,margin:46,pages:1});
   expect(board.items.map(p=>p.photo)).toEqual(items.map(p=>p.photo));
   expect(Math.max(...board.items.map(p=>p.x+p.width))).toBeCloseTo(w-46);
   expect(Math.max(...board.items.map(p=>p.y+p.height))).toBeCloseTo(h-46);
  });
 }
});
test('each frame keeps the photo and a positive aperture in all templates',()=>{
 expect(styles).toHaveLength(13);
 for(const ratio of ratios.slice(0,4))templates.forEach((_,design)=>{
  for(const p of template(design,ratio))styles.forEach((_,frame)=>{
   const photo={uri:'a',preview:'a',zoom:2,horizontal:.2,vertical:0};
   const item=reframe({...p,photo},frame),box=windowBox(item);
   expect(item.photo).toBe(photo);
   expect(Math.min(box.width,box.height)).toBeGreaterThan(0);
   expect(item.x+item.width/2).toBeCloseTo(p.x+p.width/2);
  });
 });
});
test('a crossing print moves intact with its centre page',()=>{
 const p:Board={design:0,ratio:'4:5',gap:0,margin:0,pages:1,items:[{...template(0,'4:5')[0],x:700,width:600}]};
 const added=changePage(p,0,'add');
 expect(added.pages).toBe(2);
 expect(added.items[0].x+added.items[0].width-1080).toBe(220);
 const moved=changePage(added,0,'right');
 expect(moved.items[0].x).toBe(1780);
 const copy=changePage(moved,1,'copy');
 expect(copy.pages).toBe(3);
 expect(changePage(copy,2,'remove')).toEqual(moved);
});

test('only visible pages receive a crossing print, including its rotated corners',()=>{
 const item={...template(0,'4:5')[0],width:400,height:400,x:680};
 expect(onPage(item,'4:5',0)).toBe(true);
 expect(onPage(item,'4:5',1)).toBe(false);
 expect(onPage({...item,angle:45},'4:5',1)).toBe(true);
 expect(onPage({...item,angle:45},'4:5',2)).toBe(false);
});
