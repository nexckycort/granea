// App Review 5.1.1(iv) rejected 0.2.2 because this step told people to allow the camera.
import {mock} from 'bun:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {translators} from '../../src/i18n/copy.ts';

let language='es';
let denied=0;
const jsx=(type,props)=>({type,props});
mock.module('react/jsx-dev-runtime',()=>({jsxDEV:jsx}));
mock.module('react/jsx-runtime',()=>({jsx,jsxs:jsx}));
mock.module('react-native',()=>({View:'view'}));
mock.module('../../src/components/ui/ui',()=>({Button:'button',Txt:'txt'}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>translators[language]}));
mock.module('../../src/lib/permissions',()=>({showCameraDenied:()=>{denied++;}}));
const {CameraPermission}=await import('../../src/camera/camera-permission.tsx');

let requests=0;
const step=granted=>CameraPermission({reason:'why',request:async()=>{requests++;return granted;}}).props.children;
for(const [next,label] of [['es','Continuar'],['en','Continue']]){
 language=next;
 const [reason,button]=step(true);
 assert.equal(reason.props.children,'why');
 assert.equal(button.props.children,label);
}
for(const granted of [true,false]){
 step(granted)[1].props.onPress();
 await new Promise(resolve=>setTimeout(resolve));
}
assert.equal(requests,2);
assert.equal(denied,1);

for(const screen of ['camera/live-photo-camera','collage/booth','presets/qr-scanner']){
 const source=readFileSync(new URL('../../src/'+screen+'.tsx',import.meta.url),'utf8');
 assert.match(source,/<CameraPermission reason=\{t\('[^']+'\)\} request=\{permission\.requestPermission\}\/>/,screen);
 assert.doesNotMatch(source,/requestPermission\(/,screen);
}
