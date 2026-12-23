// Writes an Ultra HDR JPEG from a regular one, for android-export-formats.mjs. Needs ffmpeg.
// The gain map brightens the light areas of the photo, so a wrong rotation or crop is easy to see on an HDR screen.
// Usage: node make-ultra-hdr.mjs photo.jpg ultra-hdr.jpg
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const [input,output]=process.argv.slice(2);
assert.ok(input&&output,'Usage: node make-ultra-hdr.mjs photo.jpg ultra-hdr.jpg');
const jpeg=(filter,pixels)=>{
 const bytes=execFileSync('ffmpeg',['-v','error','-i',input,'-map_metadata','-1','-vf',filter,'-pix_fmt',pixels,
  '-frames:v','1','-q:v','2','-f','mjpeg','-'],{maxBuffer:200_000_000});
 assert.equal(bytes.readUInt16BE(0),0xffd8);
 return bytes;
};
const segment=(marker,...parts)=>{
 const body=Buffer.concat(parts.map(part=>typeof part==='string'?Buffer.from(part,'latin1'):part));
 const head=Buffer.from([0xff,marker,0,0]);
 head.writeUInt16BE(body.length+2,2);
 return Buffer.concat([head,body]);
};
const xmp=(namespaces,attributes,content='')=>segment(0xe1,'http://ns.adobe.com/xap/1.0/\0',
 `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" ${namespaces} ${attributes}>${content}</rdf:Description></rdf:RDF></x:xmpmeta>`);
const withSegments=(bytes,...segments)=>Buffer.concat([bytes.subarray(0,2),...segments,bytes.subarray(2)]);
const gains='xmlns:hdrgm="http://ns.adobe.com/hdr-gain-map/1.0/"';

const map=withSegments(jpeg("scale=trunc(iw/8)*2:trunc(ih/8)*2,lutyuv=y='if(gt(val,150),(val-150)*2.4,0)'",'gray'),
 xmp(gains,'hdrgm:Version="1.0" hdrgm:GainMapMin="0" hdrgm:GainMapMax="2" hdrgm:Gamma="1" hdrgm:OffsetSDR="0.015625" hdrgm:OffsetHDR="0.015625" hdrgm:HDRCapacityMin="0" hdrgm:HDRCapacityMax="2" hdrgm:BaseRenditionIsHDR="False"'));

const item=attributes=>`<rdf:li rdf:parseType="Resource"><Container:Item ${attributes}/></rdf:li>`;
const directory=xmp(gains+' xmlns:Container="http://ns.google.com/photos/1.0/container/" xmlns:Item="http://ns.google.com/photos/1.0/container/item/"','hdrgm:Version="1.0"',
 `<Container:Directory><rdf:Seq>${item('Item:Semantic="Primary" Item:Mime="image/jpeg"')}${item(`Item:Semantic="GainMap" Item:Mime="image/jpeg" Item:Length="${map.length}"`)}</rdf:Seq></Container:Directory>`);

const base=jpeg('null','yuvj420p');
function pictures(primary,secondary,start){
 const tiff=Buffer.alloc(82);
 tiff.write('MM\0*','latin1');tiff.writeUInt32BE(8,4);tiff.writeUInt16BE(3,8);
 const field=(index,tag,type,count)=>{const at=10+index*12;tiff.writeUInt16BE(tag,at);tiff.writeUInt16BE(type,at+2);tiff.writeUInt32BE(count,at+4);return at+8;};
 tiff.write('0100',field(0,0xb000,7,4),'latin1');
 tiff.writeUInt32BE(2,field(1,0xb001,4,1));
 tiff.writeUInt32BE(50,field(2,0xb002,7,32));
 tiff.writeUInt32BE(0x030000,50);tiff.writeUInt32BE(primary,54);
 tiff.writeUInt32BE(secondary,70);tiff.writeUInt32BE(primary-start,74);
 return segment(0xe2,'MPF\0',tiff);
}
const primary=base.length+directory.length+pictures(0,0,0).length;
// Offsets count from the TIFF header, after the start marker, the directory and the header of the segment.
const photo=withSegments(base,directory,pictures(primary,map.length,2+directory.length+8));
assert.equal(photo.length,primary);
writeFileSync(output,Buffer.concat([photo,map]));
console.log(output,'gain map of',map.length,'bytes');
