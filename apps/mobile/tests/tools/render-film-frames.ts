// Draws the film borders over the sample photos with the stages of the app, one PNG per case and a contact sheet.
// bun test ./tests/tools/render-film-frames.ts, with FRAMES_OUT set to an empty folder outside the repository.
import {mkdirSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {test} from 'bun:test';
import {renderPhoto} from '../fixtures/photo-render';
import {Skia,asset} from '../fixtures/retouch-skia';
import {cameraEdit} from '../../src/camera/analog-camera';
import {freshEdit,type Edit} from '../../src/editor/model';
import {photoExportPlan} from '../../src/export/export-plan';
import type {FilmKind} from '../../src/frames/film-geometry';

const folder=process.env.FRAMES_OUT;
const film=(type:FilmKind,amount:number,label='Granea')=>({id:type,type,amount,label,intensity:100,enabled:true});
const cases:[name:string,photo:string,edit:Partial<Edit>][]=[
 ['35-landscape','coast.jpg',{crop:'3:2',layers:[film('film-135',12,'Campo 35')]}],
 ['35-portrait','portrait.jpg',{crop:'2:3',layers:[film('film-135',24,'Alba rosa')]}],
 ['65x24','mountain.jpg',{crop:'65:24',layers:[film('film-135',7,'Campo 35')]}],
 ['24x65','city.jpg',{crop:'24:65',layers:[film('film-135',7,'Campo 35')]}],
 ['6x6','flowers.jpg',{crop:'1:1',layers:[film('film-120',5,'Patio 120')]}],
 ['645','hills.jpg',{crop:'4:3',layers:[film('film-120',9,'Valle 120')]}],
 ['6x7','person.jpg',{crop:'56:67',layers:[film('film-120',3,'Patio 120')]}],
 ['4x5-portrait','waves.jpg',{layers:[film('film-4x5',2,'Placa Bogotá')]}],
 ['4x5-landscape','sunset.jpg',{crop:'5:4',layers:[film('film-4x5',2,'Granea')]}],
 ['camera-archive','city.jpg',cameraEdit({profile:'archive',seed:1234,exposure:0,temperature:0})],
];

test('film borders',()=>{
 if(!folder)return;
 mkdirSync(folder,{recursive:true});
 const cell=560,columns=4,gap=28;
 const sheet=Skia.Surface.Make(columns*(cell+gap)+gap,Math.ceil(cases.length/columns)*(cell+gap)+gap)!;
 const canvas=sheet.getCanvas();
 canvas.clear(Skia.Color('#77736c'));
 for(const [index,[name,photo,changes]] of cases.entries()){
  const image=asset(photo),edit={...freshEdit(),...changes};
  const size=photoExportPlan(image.width(),image.height(),edit,'Original',cell*2);
  const {data}=renderPhoto(image,edit,size.width,size.height);
  const drawn=Skia.Image.MakeImage({...size,colorType:4,alphaType:1},Skia.Data.fromBytes(data),size.width*4)!;
  writeFileSync(path.join(folder,name+'.png'),drawn.encodeToBytes());
  const scale=cell/Math.max(size.width,size.height),w=size.width*scale,h=size.height*scale;
  const x=gap+(index%columns)*(cell+gap)+(cell-w)/2,y=gap+Math.floor(index/columns)*(cell+gap)+(cell-h)/2;
  canvas.drawImageRectOptions(drawn,Skia.XYWHRect(0,0,size.width,size.height),Skia.XYWHRect(x,y,w,h),1,2);
 }
 sheet.flush();
 writeFileSync(path.join(folder,'contact-sheet.png'),sheet.makeImageSnapshot().encodeToBytes());
},600_000);
