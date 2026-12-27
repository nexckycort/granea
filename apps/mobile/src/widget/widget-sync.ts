import type {Photo} from '../editor/model';
import type {Language} from '../i18n/copy';
import {createQueue} from '../lib/serial';
import {hasEveryPhoto} from '../library/find-photo';
import {planWidget,sameWidget,type WidgetState} from './widget-plan';

export type WidgetHost={
 installed:()=>Promise<boolean>;
 read:()=>Promise<WidgetState|null>;
 /** Takes the rendered files, by name. Resolves to false when there is no widget left to show them. */
 publish:(state:WidgetState,rendered:ReadonlyMap<string,string>)=>Promise<boolean>;
 clear:()=>Promise<void>;
 /** Returns the location of a temporary file. */
 render:(photo:Photo)=>Promise<string>;
 /** Lets the app draw between two photos. */
 pause:()=>Promise<void>;
 /** Timers stop in the background, and a render that waits for one would hold up exports. */
 active:()=>boolean;
 report:(error:unknown)=>void;
};

/** Photos rendered before the widget is updated, so a new one fills up soon without redrawing for each. */
const batch=4;
const calm={quiet:1500,busy:5000};

/**
 * Keeps the widget in step with the saved library. It waits until the library has been quiet for a moment, and
 * for longer while a photo is being edited. Photos that were deleted leave the widget without waiting.
 */
export function createWidgetSync(host:WidgetHost,delay=calm){
 const inOrder=createQueue();
 const failed=new Set<string>();
 let latest:readonly Photo[]|null=null;
 let language:Language|null=null;
 let busy=false;
 let timer:ReturnType<typeof setTimeout>|undefined;
 /** Ids on the widget, null without a widget, and undefined until the first look. */
 let shown:string[]|null|undefined;

 const quietly=(work:()=>Promise<void>)=>{void inOrder(work).catch(host.report);};
 function schedule(wait=busy?delay.busy:delay.quiet){
  clearTimeout(timer);
  timer=setTimeout(()=>quietly(update),wait);
 }
 async function publish(state:WidgetState,rendered:ReadonlyMap<string,string>){
  const published=await host.publish(state,rendered);
  shown=published?state.photos.map(({id})=>id):null;
  return published;
 }

 async function prune(){
  const stored=await host.read();
  if(!stored||!latest)return;
  const present=new Set(latest.map(({id})=>id));
  const photos=stored.photos.filter(({id})=>present.has(id));
  if(photos.length<stored.photos.length)await publish({...stored,photos},new Map());
 }

 async function update(){
  if(!latest||!language||!host.active())return;
  if(!await host.installed()){
   shown=null;
   await host.clear();
   return;
  }
  for(;;){
   const photos=latest,spoken=language,wasBusy=busy;
   /** Whether something newer is already waiting for its own turn. */
   const superseded=()=>latest!==photos||language!==spoken||busy!==wasBusy||!host.active();
   const stored=await host.read();
   const plan=planWidget(photos,stored?.photos??[]);
   const waiting=plan.missing.filter(({file})=>!failed.has(file));
   const rendered=new Map<string,string>();
   for(const {photo,file} of waiting.slice(0,batch)){
    if(superseded())break;
    try{rendered.set(file,await host.render(photo));}
    catch(error){failed.add(file);host.report(error);}
    await host.pause();
   }
   // A photo may have been deleted while it was being rendered.
   const current=latest===photos?plan:planWidget(latest,stored?.photos??[]);
   const state={language,photos:current.entries(rendered)};
   if(!rendered.size&&stored&&sameWidget(stored,state))shown=state.photos.map(({id})=>id);
   else if(!await publish(state,rendered))return;
   if(superseded()||waiting.length<=batch)return;
  }
 }

 return {
  /** Call it only with a library that is already on disk. */
  saved(photos:readonly Photo[]){
   if(photos===latest)return;
   latest=photos;
   if(shown===undefined||(shown&&!hasEveryPhoto(photos,shown)))quietly(prune);
   schedule();
  },
  speak(next:Language){
   if(next===language)return;
   language=next;
   schedule();
  },
  setBusy(next:boolean){
   if(next===busy)return;
   busy=next;
   schedule();
  },
  /** A widget may have been added or removed, or the app came back. */
  wake(){schedule(0);},
 };
}
