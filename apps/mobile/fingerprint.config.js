const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {expo}=require('./app.json');
const production=require('./eas.json').build.production;

// Shared JS can ship over the air. The update client patch and native release flags require a binary.
module.exports={
 extraSources:[
  {type:'contents',id:'appMajorVersion',contents:expo.version.split('.')[0]},
  {type:'contents',id:'updateClientPatch',contents:readFileSync(join(__dirname,'../../patches/expo-updates.patch'),'utf8')},
  {type:'contents',id:'nativeReleaseSettings',contents:JSON.stringify([production.channel,production.android.env])},
 ],
};
