import {requireOptionalNativeModule} from 'expo';
import type {RawSettings} from './raw-model';

/** Without a temperature the native side uses the white balance the camera recorded. */
type DevelopOptions={exposure:number;temperature?:number;tint?:number;maxSide?:number};
export type RawModule={develop(inputUri:string,outputUri:string,options:DevelopOptions):Promise<unknown>};

/** Missing in builds made before the module existed. */
export const rawModule=()=>requireOptionalNativeModule<RawModule>('GraneaRaw');

export const nativeOptions=({exposure,balance}:RawSettings,maxSide=0):DevelopOptions=>({exposure,...balance,maxSide});
