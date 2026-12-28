/** Consecutive items and their JSON, separated by commas and without the brackets of the list. */
type Run<T>={items:T[];text:string};

/** Items per run. A changed item writes the text of its whole run again, and each run costs a call and a string. */
const runSize=32;
/** Characters kept between calls, at most 48 MB because Hermes stores two bytes for each one. About 6,300 photos with five steps fit. */
export const keptLimit=24*1024*1024;

/** Tests run without `__DEV__`. Release builds replace it with false. */
const checked=typeof __DEV__==='undefined'||__DEV__;
function freeze(value:unknown){
 if(typeof value!=='object'||value===null||Object.isFrozen(value))return;
 Object.freeze(value);
 Object.values(value).forEach(freeze);
}

/**
 * Serializes a list again and again as it changes. The text of items that are the same objects as in the previous
 * call is reused, so an item must never be modified in place. Development builds and tests freeze it, and whatever
 * it holds, to catch that. Only the text of the last list is kept, up to `limit` characters. `convert` receives in
 * order every item without text, and tells with `reusable` whether its text depends on nothing else. The result is
 * the JSON in pieces to join with commas, because every copy of the text of a large library takes time.
 */
export function createListText<T extends object>(limit=keptLimit){
 let kept=new Map<T,Run<T>>();
 return (items:readonly T[],convert:(item:T)=>{value:object;reusable:boolean})=>{
  const next=new Map<T,Run<T>>(),texts:string[]=[];
  let length=0;
  let pending:T[]=[],values:object[]=[],keep=true;
  const add=(run:Run<T>)=>{
   texts.push(run.text);
   if(length+run.text.length>limit)return;
   length+=run.text.length;
   next.set(run.items[0]!,run);
  };
  const finish=()=>{
   if(!pending.length)return;
   const text=JSON.stringify(values).slice(1,-1);
   if(keep){
    if(checked)pending.forEach(freeze);
    add({items:pending,text});
   }else texts.push(text);
   pending=[];values=[];
  };
  for(let index=0;index<items.length;){
   const item=items[index]!,run=kept.get(item);
   // A short run joins the items before it, so items added one by one do not end up in a run each.
   const joins=pending.length>0&&keep&&run!==undefined&&pending.length+run.items.length<=runSize;
   if(run&&!joins&&run.items.every((other,offset)=>other===items[index+offset])){
    finish();
    add(run);
    index+=run.items.length;
    continue;
   }
   const {value,reusable}=convert(item);
   if(pending.length===runSize||reusable!==keep)finish();
   keep=reusable;
   pending.push(item);values.push(value);
   index++;
  }
  finish();
  kept=next;
  // Brackets go on the short pieces at the ends, so the whole text is not copied to add them.
  texts[0]='['+(texts[0]??'');
  texts.push(texts.pop()!+']');
  return texts;
 };
}
