import {mock} from 'bun:test';
import assert from 'node:assert/strict';

process.env.EXPO_PUBLIC_NEXO_KEY='test';
const files=new Map();
let full=false,locked=false;
class File{
 constructor(_,name){this.name=name;}
 get exists(){return files.has(this.name);}
 textSync(){return files.get(this.name);}
 writeSync(value){
  if(full)throw new Error('disk full');
  files.set(this.name,value);
 }
 create(){
  if(locked)throw new Error('read only');
  files.set(this.name,'');
 }
 delete(){files.delete(this.name);}
}
mock.module('expo-file-system',()=>({Paths:{document:{}},Directory:class{exists=true;},File}));
mock.module('expo-constants',()=>({default:{expoConfig:{version:'test'}}}));
mock.module('expo-updates',()=>({isEmbeddedLaunch:false,updateId:'test-ota',channel:'production',runtimeVersion:'test-runtime'}));
mock.module('react-native',()=>({Platform:{OS:'ios',Version:17}}));
mock.module('@nexckycort/nexo',()=>({createNexo:({reportErrors,app,anonymousId})=>({
 app,anonymousId,
 enabled:true,isErrorReportingEnabled:()=>reportErrors,
 setErrorReporting:value=>{reportErrors=value;},
 captureException:()=>assert.equal(reportErrors,false),
})}));
const reported=[];
mock.module('@nexckycort/nexo/react-native',()=>({reportNativeCrash:client=>{reported.push(client.isErrorReportingEnabled());}}));
const {nexo,setErrorReports}=await import('../../src/diagnostics/nexo.ts');
assert.equal(nexo.app.updateId,'test-ota');
assert.equal(nexo.app.channel,'production');
assert.equal(nexo.app.runtimeVersion,'test-runtime');
assert.equal(nexo.anonymousId,true);
assert.equal(nexo.isErrorReportingEnabled(),true);
setErrorReports(true);
full=true;
setErrorReports(false);
assert.equal(nexo.isErrorReportingEnabled(),false);
const restart=await import('../../src/diagnostics/nexo.ts?restart');
// Each start collects the crash of the previous run, after the client knows the choice.
assert.deepEqual(reported,[true,false]);
assert.equal(restart.nexo.isErrorReportingEnabled(),false);
assert.throws(()=>restart.setErrorReports(true));
assert.equal(restart.nexo.isErrorReportingEnabled(),false);
full=false;
setErrorReports(true);

let dialog;
const jsx=(type,props)=>({type,props});
mock.module('react/jsx-dev-runtime',()=>({jsxDEV:jsx,Fragment:'fragment'}));
mock.module('react/jsx-runtime',()=>({jsx,jsxs:jsx,Fragment:'fragment'}));
mock.module('react',()=>({useState:init=>[init(),()=>{}]}));
mock.module('expo-router',()=>({router:{}}));
mock.module('lucide-react-native',()=>({Bug:'bug',Lightbulb:'idea'}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>key=>key}));
mock.module('../../src/components/ui/ui',()=>({Group:'Group',Row:'Row',ToggleRow:'ToggleRow',Txt:'Txt'}));
mock.module('../../src/components/ui/dialog',()=>({showDialog:(title,message,actions)=>{dialog={title,message,actions};}}));
const {HelpGroup}=await import('../../src/diagnostics/help-group');
const group=HelpGroup().props.children.find(child=>child.type==='Group');
full=locked=true;
group.props.children.find(child=>child.type==='ToggleRow').props.onChange(false);
assert.equal(nexo.isErrorReportingEnabled(),false);
assert.match(dialog.message,/reiniciar/);
full=locked=false;
dialog.actions.find(action=>action.text==='Reintentar').onPress();
assert.equal((await import('../../src/diagnostics/nexo.ts?retry')).nexo.isErrorReportingEnabled(),false);
