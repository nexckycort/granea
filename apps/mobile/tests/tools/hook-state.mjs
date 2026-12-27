import {mock} from 'bun:test';
const state=[];
let cursor=0;
export const useState=initial=>{
 const i=cursor++;
 if(!(i in state))state[i]=typeof initial==='function'?initial():initial;
 return [state[i],next=>{state[i]=next;}];
};
export const useRef=current=>useState(()=>({current}))[0];
const jsx=(type,props)=>({type,props});
mock.module('react/jsx-dev-runtime',()=>({jsxDEV:jsx,Fragment:'fragment'}));
mock.module('react/jsx-runtime',()=>({jsx,jsxs:jsx,Fragment:'fragment'}));
export const beginRender=()=>{cursor=0;};
