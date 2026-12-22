import {clamp,type Edit} from '../editor/model';
import type {Sample} from './statistics';

// One high-contrast edge per sampled column prevents a textured patch
// from outvoting a continuous horizon. Reject conflicting line directions.
export function horizonAngle({width,height,pixels}:Sample){
 if(width<48||height<24)return null;
 const points:{x:number;y:number}[]=[];
 const margin=Math.max(2,Math.ceil(height*.1));
 const step=Math.ceil(width/192);
 const luma=(i:number)=>(pixels[i]+2*pixels[i+1]+pixels[i+2])/4;
 for(let x=0;x<width;x+=step){
  let strongest=18,row=-1;
  for(let y=margin;y<height-margin;y++){
   const i=(width*y+x)*4;
   if(!pixels[i+3])continue;
   const offset=width*4;
   const contrast=Math.abs(luma(i+offset)-luma(i-offset));
   if(contrast>strongest){row=y;strongest=contrast;}
  }
  if(row>=0)points.push({x:x-width/2,y:row});
 }
 const columns=Math.ceil(width/step);
 if(points.length<columns*.55)return null;
 const scores:number[]=[];
 const bins=new Uint16Array(height+width);
 for(let i=-48;i<=48;i++){
  bins.fill(0);
  const slope=Math.tan(i*Math.PI/720);
  let peak=0;
  for(const {x,y} of points){
   const b=Math.round(y-slope*x+width/2);
   bins[b]++;
   peak=Math.max(peak,bins[b]*2+bins[b-1]+bins[b+1],bins[b-1]*2+bins[b]+bins[b-2],bins[b+1]*2+bins[b]+bins[b+2]);
  }
  scores.push(peak);
 }
 const best=Math.max(...scores);
 if(best<columns*1.05)return null;
 const index=scores.indexOf(best);
 const separation=Math.ceil(Math.max(2,160/width)*4);
 if(scores.some((score,i)=>Math.abs(i-index)>=separation&&score>best*.8))return null;
 return (index-48)/4;
}

export function levelHorizon(edit:Edit,frame:Sample):Edit|null{
 const angle=horizonAngle(frame);
 if(angle===null)return null;
 // The shader mirrors the output before applying the inverse rotation.
 const straighten=clamp(edit.straighten+(edit.flip?angle:-angle),-45,45);
 return straighten===edit.straighten?edit:{...edit,straighten};
}
