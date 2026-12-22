import {test} from 'bun:test';
import assert from 'node:assert/strict';
import {aspect,captionBox,formats,layout,stickerBox,type Project} from '../src/creative/layout';
import {freshEdit,type Photo} from '../src/editor/model';

const photo:Photo={id:'a',name:'sample',uri:'a.jpg',preview:'b.jpg',width:400,height:600,created:0,history:[],favorite:false,edit:freshEdit()};
const project:Project={photo,format:'Automático',horizontal:8,vertical:12,paper:'#ffffff',layers:[]};
const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-6);

test('creative canvas keeps full edited photographs across preview and export',()=>{
 for(const format of formats){
  const p={...project,format,pair:{...photo,edit:{...photo.edit,rotation:90}}};
  const a=layout(p,360,281),b=layout(p,2048,2048);
  assert.equal(a.images.length,2);
  near(a.width/a.height,b.width/b.height);
  for(const [index,{box,photo:item}] of a.images.entries()){
   const other=b.images[index].box;
   near(box.width/box.height,aspect(item));
   near(box.x/a.width,other.x/b.width);
   near(box.y/a.height,other.y/b.height);
   assert.ok(box.y>=a.height*.12-1e-6);
  }
  const [left,right]=a.images;
  assert.ok(right.box.x>left.box.x+left.box.width);
 }
});
test('custom margins enlarge the canvas without cropping',()=>{
 const {images,width,height}=layout(project,1000,1000);
 near(images[0].box.x,width*.08);
 near(images[0].box.y,height*.12);
});
test('stickers crop around their center and captions scale to the available width',()=>{
 const sticker=stickerBox({kind:'sticker',photo,round:true,x:100,y:100,rotation:0,size:50},200,400);
 assert.equal(sticker.radius,50);
 assert.equal(sticker.y,300);
 assert.equal(sticker.imageHeight,150);
 const text=captionBox({kind:'text',font:'Inter',effect:'Sombra',ink:'white',x:50,y:50,size:10,rotation:0,text:'sample'},200,400,1200);
 near(text.scale*1200+2*text.x,200);
});
