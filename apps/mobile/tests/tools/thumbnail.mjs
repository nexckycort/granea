import {mock} from 'bun:test';
import assert from 'node:assert/strict';
const jsx=(type,props,key)=>({type,props,key});
mock.module('react/jsx-dev-runtime',()=>({jsxDEV:jsx}));
mock.module('react/jsx-runtime',()=>({jsx,jsxs:jsx}));
// One state slot per mounted frame, like a component that keeps its state between renders.
let state;
mock.module('react',()=>({useState:()=>[state,value=>{state=value;}]}));
mock.module('react-native',()=>({Image:'image'}));
const reported=[];
mock.module('../../src/lib/image-cache',()=>({reportImageFailure:uri=>reported.push(uri)}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>text=>text}));
mock.module('../../src/components/ui/ui',()=>({Txt:'txt'}));
const {Thumbnail}=await import('../../src/library/thumbnail.tsx');

const style={width:90,height:106};
const draw=photo=>Thumbnail({photo,style,resizeMode:'cover'});
const mount=photo=>{state=undefined;return draw(photo);};
const photo={id:'a',thumb:'file:///a-thumb.jpg',preview:'file:///a-preview.jpg'};

// The thumbnail comes first, with the style and fit the caller asked for.
let view=mount(photo);
assert.equal(view.type,'image');
assert.equal(view.props.source.uri,photo.thumb);
assert.equal(view.props.style,style);
assert.equal(view.props.resizeMode,'cover');
assert.equal(view.key,photo.thumb);

// A damaged thumbnail is reported for repair and the preview takes its place in a view of its own.
const thumbFailed=view.props.onError;
thumbFailed();
view=draw(photo);
assert.equal(view.props.source.uri,photo.preview);
assert.equal(view.key,photo.preview);
assert.deepEqual(reported,[photo.thumb]);

// A frame that returns to the screen does not read the damaged thumbnail again, nor report it twice.
view=mount(photo);
assert.equal(view.props.source.uri,photo.preview);
assert.deepEqual(reported,[photo.thumb]);

// The preview is the last picture: when it fails too, the frame says so.
view.props.onError();
view=draw(photo);
assert.equal(view.type,'txt');
assert.deepEqual(reported,[photo.thumb,photo.preview]);

// A failed preview is tried again by the next frame.
view=mount(photo);
assert.equal(view.props.source.uri,photo.preview);

// Repaired files have new names, so the same frame shows the new thumbnail without being mounted again.
view.props.onError();
const repaired={...photo,thumb:'file:///a-thumb-2.jpg',preview:'file:///a-preview-2.jpg'};
view=draw(repaired);
assert.equal(view.props.source.uri,repaired.thumb);
assert.notEqual(view.key,photo.preview);

// A photo imported before thumbnails existed shows its preview and never remembers it as damaged.
const old={id:'b',preview:'file:///b-preview.jpg'};
view=mount(old);
assert.equal(view.props.source.uri,old.preview);
view.props.onError();
assert.equal(mount(old).props.source.uri,old.preview);
