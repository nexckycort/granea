/** Release stacks point at the bundle through the path of the installed app. Only its name is useful. */
const bundle=/[^\s"'()\\]*\/((?:main\.jsbundle|index\.android\.bundle))/g;
const uri=/\b(?:file|content|ph|assets-library):\/\/[^\s"'()\\]*/g;
const path=/(?<![\w.])\/(?:data|storage|sdcard|private|var|Users)\/[^"'()\\:,]*/g;

/** Removes file locations, which can hold the name a person gave to a photo. */
export function scrub(text:string){
 return text.replace(bundle,'$1').replace(uri,'<file>').replace(path,'<file>');
}

const isRecord=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);

/** Cleans a request to Nexo. What the person wrote in a message is sent as written. */
export function scrubBody(url:string,body:string){
 if(!url.endsWith('/v1/feedback'))return scrub(body);
 const sent:unknown=JSON.parse(body);
 if(!isRecord(sent))return body;
 const metadata:unknown=JSON.parse(scrub(JSON.stringify(sent.metadata??{})));
 return JSON.stringify({...sent,metadata});
}
