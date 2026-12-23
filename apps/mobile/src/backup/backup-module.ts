import {requireOptionalNativeModule} from 'expo';
import type {StoredFile} from './manifest';

/** Implemented in `modules/granea-backup`. Paths are relative to the document directory. */
export type BackupModule={
 list(folders:readonly string[]):Promise<StoredFile[]>;
 move(from:readonly string[],to:readonly string[],replace:boolean):Promise<void>;
 remove(paths:readonly string[]):Promise<void>;
 identical(a:string,b:string):Promise<boolean>;
 chooseArchive():Promise<string|null>;
 readManifest(archive:string):Promise<string>;
 write(destination:string,paths:readonly string[],sizes:readonly number[]):Promise<void>;
 extract(archive:string,folder:string,paths:readonly string[],sizes:readonly number[]):Promise<void>;
 begin():void;
 cancel():void;
 addListener(event:'onProgress',listener:(event:{bytes:number})=>void):{remove():void};
 /** Android. Creates an empty document where the user chooses. */
 chooseDestination?(name:string):Promise<string|null>;
 /** Android. Deletes a document that did not receive a complete backup. */
 discard?(destination:string):Promise<void>;
 /** iOS. Moves a finished backup to the place the user chooses. */
 handOver?(archive:string):Promise<string|null>;
};

/** Missing in builds made before the module existed. */
export const backupModule=()=>requireOptionalNativeModule<BackupModule>('GraneaBackup');
