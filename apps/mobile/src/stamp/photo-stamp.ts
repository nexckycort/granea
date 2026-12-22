export const stampPositions=['Bottom right','Bottom left','Top right','Top left'] as const;
type StampPosition=typeof stampPositions[number];
export const inks=['Classic','Amber','Rose','Ice'] as const;
export const fonts=['Inter','Serif','Italic'] as const;
export const dates=['YYYY-MM-DD','DD.MM.YY',"'YY MM DD"] as const;
export type PhotoStamp={ink?:typeof inks[number];font?:typeof fonts[number];format?:typeof dates[number];text:string;date?:string;position:StampPosition;light:boolean};

export const blankStamp:PhotoStamp={text:'',position:'Bottom right',light:true};

export function stampText(stamp?:PhotoStamp){
 if(!stamp)return '';
 const [year,month,day]=stamp.date?.split('-')??[];
 const date=!year?'':stamp.format==='DD.MM.YY'?day+'.'+month+'.'+year.slice(2):stamp.format==="'YY MM DD"?"'"+year.slice(2)+' '+month+' '+day:stamp.date;
 return [stamp.text.trim(),date].filter(Boolean).join('  ·  ');
}

export function stampPlacement(stamp:PhotoStamp,width:number,height:number,textWidth:number,fontSize:number){
 const margin=Math.min(width,height)*.035;
 return {
  x:stamp.position.endsWith('right')?Math.max(margin,width-margin-textWidth):margin,
  y:stamp.position.startsWith('Top')?margin+fontSize:height-margin,
  color:stamp.ink==='Amber'?'#ff932e':stamp.ink==='Rose'?'#ff8299':stamp.ink==='Ice'?'#88e8ff':stamp.light?'#fff1d4':'#24211d',
 };
}

export function validateStamp(value:unknown):PhotoStamp|undefined{
 if(!value||typeof value!=='object')return;
 const {text,date,position,light,ink,font,format}=value as Record<string,unknown>;
 if(typeof text!=='string')return;
 return {
  ink:inks.find(v=>v===ink),font:fonts.find(v=>v===font),format:dates.find(v=>v===format),
  text:text.slice(0,60),
  date:typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)?date:undefined,
  position:stampPositions.find(item=>item===position)??blankStamp.position,
  light:light!==false,
 };
}
