export const stampPositions=['Bottom right','Bottom left','Top right','Top left'] as const;
type StampPosition=typeof stampPositions[number];
export type PhotoStamp={text:string;date?:string;position:StampPosition;light:boolean};

export const blankStamp:PhotoStamp={text:'',position:'Bottom right',light:true};

export function stampText(stamp?:PhotoStamp){
 return stamp?[stamp.text.trim(),stamp.date].filter(Boolean).join('  ·  '):'';
}

export function stampPlacement(stamp:PhotoStamp,width:number,height:number,textWidth:number,fontSize:number){
 const margin=Math.min(width,height)*.035;
 return {
  x:stamp.position.endsWith('right')?Math.max(margin,width-margin-textWidth):margin,
  y:stamp.position.startsWith('Top')?margin+fontSize:height-margin,
  color:stamp.light?'#fff1d4':'#24211d',
 };
}

export function validateStamp(value:unknown):PhotoStamp|undefined{
 if(!value||typeof value!=='object')return;
 const {text,date,position,light}=value as Record<string,unknown>;
 if(typeof text!=='string')return;
 return {
  text:text.slice(0,60),
  date:typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)?date:undefined,
  position:stampPositions.find(item=>item===position)??blankStamp.position,
  light:light!==false,
 };
}
