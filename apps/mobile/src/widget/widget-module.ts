import {requireOptionalNativeModule} from 'expo';

type WidgetModule={
 isInstalled():Promise<boolean>;
 read():Promise<string|null>;
 /** Moves the files at `uris` out of the cache, under the given names, and updates every widget. */
 publish(manifest:string,names:string[],uris:string[]):Promise<boolean>;
 clear():Promise<void>;
 /** Whether the launcher can add the widget when the app asks. Never on iOS. */
 canPin():boolean;
 pin():boolean;
 addListener(event:'onChange',listener:()=>void):{remove():void};
};

/** Missing on iOS unless the build includes the widget extension. See `docs/widget.md`. */
export const widgetModule=requireOptionalNativeModule<WidgetModule>('GraneaWidget');
