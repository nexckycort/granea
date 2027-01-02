import {isObject} from '../lib/validate';
/** Release stacks point at the bundle through the path of the installed app. Only its name is useful. */
const bundle=/[^\s"'()\\]*\/((?:main\.jsbundle|index\.android\.bundle))/g;
const uri=/\b(?:file|content|ph|assets-library):\/\/[^\s"'()\\]*/g;
const path=/(?<![\w.])\/(?:data|storage|sdcard|mnt|private|var|Users)\/[^"'()\\:,]*/g;
/** A name such as “Boda (Ana).jpg” holds characters that end the patterns above, so the extension marks where it ends. */
const named=/(?:\b(?:file|content|ph|assets-library):\/|(?<![\w.])\/(?:data|storage|sdcard|mnt|private|var|Users))\/[^"\\:]*\.(?:jpe?g|png|hei[cf]|webp|gif|tiff?|avif|dng|cr[23]|nef|arw|raf|orf|rw2|cube|zip)\b/gi;
/** Apple's frameworks quote the name of a file without its path, in the quotes of the language of the phone. */
const quoted=/“[^”"\\]*”|«[^»"\\]*»|„[^“”"\\]*[“”]/g;

/** Removes file locations, which can hold the name a person gave to a photo. */
export function scrub(text:string){
 return text.replace(bundle,'$1').replace(named,'<file>').replace(quoted,'<file>').replace(uri,'<file>').replace(path,'<file>');
}

/** Cleans a request to Nexo. What the person wrote in a message is sent as written. */
export function scrubBody(url:string,body:string){
 if(!url.endsWith('/v1/feedback'))return scrub(body);
 const sent:unknown=JSON.parse(body);
 if(!isObject(sent))return body;
 const metadata:unknown=JSON.parse(scrub(JSON.stringify(sent.metadata??{})));
 return JSON.stringify({...sent,metadata});
}
