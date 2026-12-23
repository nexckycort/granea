export type Toast={id:number;message:string;action?:{text:string;onPress:()=>void}};

/** Holds the one toast on screen. A new toast replaces the previous one and restarts the timer. */
export function createToasts(visible=5000){
 let current:Toast|undefined;
 let count=0;
 let timer:ReturnType<typeof setTimeout>|undefined;
 const listeners=new Set<()=>void>();
 function set(next:Toast|undefined){
  clearTimeout(timer);
  current=next;
  listeners.forEach(listener=>listener());
 }
 function dismiss(id:number){if(current?.id===id)set(undefined);}
 return {
  subscribe(this:void,listener:()=>void){
   listeners.add(listener);
   return ()=>{listeners.delete(listener);};
  },
  current:()=>current,
  show(this:void,message:string,action?:Toast['action']){
   const id=++count;
   set({id,message,action});
   timer=setTimeout(()=>dismiss(id),visible);
  },
  /** Runs the action once, even when the button is tapped again while the toast leaves. */
  act(toast:Toast){
   if(current?.id!==toast.id)return;
   dismiss(toast.id);
   toast.action?.onPress();
  },
 };
}
