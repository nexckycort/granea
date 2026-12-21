type Frame={created:number;history:readonly {time:number}[]};

export function coverFrame<T extends Frame>(photos:readonly T[]){
 const time=(photo:T)=>photo.history.at(-1)?.time??photo.created;
 return photos.reduce<T|undefined>((best,photo)=>
  !best||time(photo)>time(best)?photo:best,undefined);
}

export function wheelItem<T>(items:readonly T[],offset:number,step:number){
 if(step<=0||!items.length)return undefined;
 return items[Math.max(0,Math.min(items.length-1,Math.round(offset/step)))];
}
