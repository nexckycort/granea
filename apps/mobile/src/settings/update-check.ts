type Result = {isRollBackToEmbedded:boolean};
type Updates = {
 checkForUpdateAsync:()=>Promise<Result & {isAvailable:boolean}>;
 fetchUpdateAsync:()=>Promise<Result & {isNew:boolean}>;
};

export async function checkForUpdates(updates:Updates, downloading:()=>void){
 const check=await updates.checkForUpdateAsync();
 if(!check.isAvailable&&!check.isRollBackToEmbedded)return 'current';
 downloading();
 const result=await updates.fetchUpdateAsync();
 return result.isNew||result.isRollBackToEmbedded?'pending':'current';
}
