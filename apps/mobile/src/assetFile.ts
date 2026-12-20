import {Asset} from 'expo-asset';

/**
 * Returns a file URI for a bundled asset. Android release builds embed images as drawable resources,
 * which Asset reports as already downloaded under a bare resource name that file and Skia APIs cannot
 * open, so those are copied into the cache first.
 */
export async function assetFile(module:number){
 const asset=Asset.fromModule(module);
 if(asset.localUri&&!asset.localUri.includes(':')){
  asset.downloaded=false;
  asset.localUri=null;
 }
 await asset.downloadAsync();
 return {uri:asset.localUri??asset.uri,width:asset.width,height:asset.height};
}
