/**
 * Splits a small graph into two sides at the lowest cost (Dinic's maximum flow). Arrays are reused
 * between runs because every object removal solves it dozens of times. Costs are kept as whole numbers
 * of eighths: with fractions, rounding could keep a flow that is almost zero alive forever.
 */
export function createCut(maxNodes:number,maxLinks:number){
 const count=maxNodes+2,source=maxNodes,sink=maxNodes+1;
 const first=new Int32Array(count),level=new Int32Array(count),cursor=new Int32Array(count);
 const queue=new Int32Array(count),trail=new Int32Array(count);
 const edges=(maxNodes+maxLinks)*2;
 const to=new Int32Array(edges),next=new Int32Array(edges),room=new Int32Array(edges);
 let used=0;
 function join(a:number,b:number,forward:number,back:number){
  to[used]=b;room[used]=Math.round(forward*8);next[used]=first[a];first[a]=used++;
  to[used]=a;room[used]=Math.round(back*8);next[used]=first[b];first[b]=used++;
 }
 function reach(){
  level.fill(-1);
  let head=0,tail=0;
  queue[tail++]=source;level[source]=0;
  while(head<tail){
   const node=queue[head++];
   for(let e=first[node];e>=0;e=next[e])if(room[e]>0&&level[to[e]]<0){level[to[e]]=level[node]+1;queue[tail++]=to[e];}
  }
  return level[sink]>=0;
 }
 /** Follows one path at a time without recursion, which could overflow the stack of Hermes. */
 function push(){
  cursor.set(first);
  let node=source,depth=0;
  for(;;){
   if(node===sink){
    let amount=Infinity,back=0;
    for(let i=0;i<depth;i++)amount=Math.min(amount,room[trail[i]]);
    for(let i=depth-1;i>=0;i--){
     const e=trail[i];
     room[e]-=amount;room[e^1]+=amount;
     if(!room[e])back=i;
    }
    depth=back;node=to[trail[back]^1];
    continue;
   }
   let e=cursor[node];
   while(e>=0&&!(room[e]>0&&level[to[e]]===level[node]+1))e=next[e];
   cursor[node]=e;
   if(e>=0){trail[depth++]=e;node=to[e];continue;}
   if(!depth)return;
   level[node]=-1;
   node=to[trail[--depth]^1];
  }
 }
 return {
  clear(){first.fill(-1);used=0;},
  /** Cost paid when the node ends with the source (`here`) or with the sink (`there`). */
  node(index:number,here:number,there:number){
   if(here>there)join(index,sink,here-there,0);
   else join(source,index,there-here,0);
  },
  /** Cost paid when `a` ends with the source and `b` with the sink, and the opposite. */
  link:join,
  /** After it runs, `isSource` tells the side of each node. */
  solve(){while(reach())push();},
  isSource:(index:number)=>level[index]>=0,
 };
}
