export type Toast={id:number;message:string;action?:{text:string;onPress:()=>void}};

/** Milliseconds on screen: enough to read a message, or to decide about one that offers an action. */
const reading={brief:2200,letter:55,action:5000};

/** Holds the one toast on screen. A new toast replaces the previous one and restarts the timer. */
export function createToasts(time=reading){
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
  /** Returns a function that takes this toast away, for when its action no longer applies. */
  show(this:void,message:string,action?:Toast['action']){
   const id=++count;
   set({id,message,action});
   timer=setTimeout(()=>dismiss(id),action?time.action:Math.max(time.brief,message.length*time.letter));
   return ()=>dismiss(id);
  },
  dismiss,
  /** Runs the action once, even when the button is tapped again while the toast leaves. */
  act(toast:Toast){
   if(current?.id!==toast.id)return;
   dismiss(toast.id);
   toast.action?.onPress();
  },
 };
}
