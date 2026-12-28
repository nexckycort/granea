/**
 * Splits a small graph into two sides at the lowest cost (maximum flow). Arrays are reused between runs
 * because every object removal solves it dozens of times. Costs are kept as whole numbers of eighths:
 * with fractions, rounding could keep a flow that is almost zero alive forever.
 *
 * Of all the cheapest splits, `isSource` gives the one with the fewest nodes beside the source. There is
 * only one, so the way the flow is found never changes the result.
 */
export function createCut(maxNodes:number,maxLinks:number){
 const first=new Int32Array(maxNodes),level=new Int32Array(maxNodes);
 /** What still arrives from the source (positive) or fits into the sink (negative). */
 const spare=new Int32Array(maxNodes);
 const leaving=new Int32Array(maxNodes),arriving=new Int32Array(maxNodes);
 /** 1 beside the source, -1 beside the sink, and 0 while it is not known. */
 const side=new Int8Array(maxNodes);
 const queue=new Int32Array(maxNodes),open=new Int32Array(maxNodes);
 const to=new Int32Array(maxLinks*2),next=new Int32Array(maxLinks*2),room=new Int32Array(maxLinks*2);
 // Loops copy these to locals, which Hermes reaches much faster than what surrounds a function.
 const graph={first,next,to,room,spare,leaving,arriving,level,side,queue,open};
 let used=0;
 function join(a:number,b:number,capacity:number){
  to[used]=b;room[used]=Math.round(capacity*8);next[used]=first[a];first[a]=used++;
 }

 /**
  * Settles the nodes whose side is certain: those that receive more than all their links can carry away,
  * and those whose sink takes everything that could arrive. Each one may settle its neighbours. Most
  * nodes end here, which leaves a much smaller problem. Returns how many remain, listed in `open`.
  */
 function settle(){
  const {first,next,to,room,spare,leaving,arriving,side,queue,open}=graph;
  leaving.fill(0);arriving.fill(0);side.fill(0);
  for(let e=0;e<used;e++){leaving[to[e^1]]+=room[e];arriving[to[e]]+=room[e];}
  let head=0,tail=0,count=0;
  for(let node=0;node<maxNodes;node++){
   const extra=spare[node];
   if(extra>0?extra>leaving[node]:-extra>=arriving[node]){side[node]=extra>0?1:-1;queue[tail++]=node;}
  }
  while(head<tail){
   const node=queue[head++],source=side[node]>0;
   for(let e=first[node];e>=0;e=next[e]){
    const other=to[e];
    if(side[other])continue;
    arriving[other]-=room[e];leaving[other]-=room[e^1];
    const extra=spare[other]+=source?room[e]:-room[e^1];
    if(extra>0?extra>leaving[other]:-extra>=arriving[other]){side[other]=extra>0?1:-1;queue[tail++]=other;}
   }
  }
  for(let node=0;node<maxNodes;node++)if(!side[node])open[count++]=node;
  return count;
 }
 /**
  * Carries flow towards the sink until none can arrive. Each round measures the steps from every node to
  * the nearest one with room in the sink, and then moves what every node holds one step closer, from the
  * farthest to the nearest, so flow that starts anywhere advances all the way in one pass.
  */
 function carry(count:number){
  const {first,next,to,room,spare,level,side,queue,open}=graph;
  for(;;){
   let head=0,tail=0,waiting=false;
   for(let i=0;i<count;i++){
    const node=open[i];
    if(spare[node]<0){level[node]=0;queue[tail++]=node;}else level[node]=-1;
   }
   while(head<tail){
    const node=queue[head++],farther=level[node]+1;
    for(let e=first[node];e>=0;e=next[e]){
     const other=to[e];
     if(level[other]>=0||side[other]||!room[e^1])continue;
     level[other]=farther;queue[tail++]=other;
     if(spare[other]>0)waiting=true;
    }
   }
   if(!waiting)return;
   while(tail>0){
    const node=queue[--tail],closer=level[node]-1;
    if(closer<0)break;
    let held=spare[node];
    if(held<=0)continue;
    for(let e=first[node];held>0&&e>=0;e=next[e]){
     const other=to[e];
     if(!room[e]||level[other]!==closer||side[other])continue;
     const amount=held<room[e]?held:room[e];
     room[e]-=amount;room[e^1]+=amount;spare[other]+=amount;held-=amount;
    }
    spare[node]=held;
   }
  }
 }
 return {
  clear(){first.fill(-1);spare.fill(0);used=0;},
  /** Cost paid when the node ends with the source (`here`) or with the sink (`there`). */
  node(index:number,here:number,there:number){
   spare[index]=here>there?-Math.round((here-there)*8):Math.round((there-here)*8);
  },
  /** Cost paid when `a` ends with the source and `b` with the sink, and the opposite. */
  link:(a:number,b:number,forward:number,back:number)=>{join(a,b,forward);join(b,a,back);},
  /** After it runs, `isSource` tells the side of each node. */
  solve(){
   const count=settle();
   carry(count);
   let head=0,tail=0;
   for(let i=0;i<count;i++)if(spare[open[i]]>0){side[open[i]]=1;queue[tail++]=open[i];}
   while(head<tail)for(let e=first[queue[head++]];e>=0;e=next[e]){
    const other=to[e];
    if(room[e]>0&&!side[other]){side[other]=1;queue[tail++]=other;}
   }
  },
  isSource:(index:number)=>side[index]>0,
 };
}
