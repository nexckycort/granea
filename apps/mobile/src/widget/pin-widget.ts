type Pinnable={
 pin():boolean;
 addListener(event:'onChange',listener:()=>void):{remove():void};
};

/**
 * Asks the launcher to add the widget and calls `added` once it is placed. Some launchers, such as Xiaomi's,
 * place it without showing anything. Returns undefined when the launcher refuses, or a way to stop waiting.
 */
export function pinWidget(module:Pinnable,added:()=>void):(()=>void)|undefined{
 // The launcher can answer before `pin` returns, so the listener comes first.
 const subscription=module.addListener('onChange',()=>{subscription.remove();added();});
 if(module.pin())return ()=>subscription.remove();
 subscription.remove();
 return undefined;
}
