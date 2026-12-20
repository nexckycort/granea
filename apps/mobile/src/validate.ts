export const isObject=(value:unknown):value is Record<string,unknown>=>
 typeof value==='object'&&value!==null&&!Array.isArray(value);

export const finite=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value);

export const bounded=(value:unknown,min:number,max:number,fallback:number)=>
 finite(value)?Math.min(max,Math.max(min,value)):fallback;

export const oneOf=<T extends string>(options:readonly T[],value:unknown,fallback:T):T=>
 options.find(option=>option===value)??fallback;

export const text=(value:unknown,max:number,fallback=''):string=>
 typeof value==='string'?value.slice(0,max):fallback;
