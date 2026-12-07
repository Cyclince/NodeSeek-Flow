// Requests for a single title may be shared across readable detail tabs.
import {hotResponse,hotRankingSender} from './hot-ranking-client.mjs';

export function earlyTitleRecord(value,id){
  if(value?.postId!==id || typeof value.earlyTitle!=='string' || !value.earlyTitle.trim() ||
     value.earlyTitle.length>2000 || !Number.isSafeInteger(value.firstObservedAtMs) ||
     value.firstObservedAtMs<=0 || value.firstObservedAtMs>8640000000000000)return null;
  return {postId:id,earlyTitle:value.earlyTitle,firstObservedAtMs:value.firstObservedAtMs};
}

export function earlyTitleSender(sender,runtimeId,id){
  if(!hotRankingSender(sender,runtimeId) || typeof id!=='string' || !/^[1-9]\d{0,15}$/.test(id) ||
     !Number.isSafeInteger(Number(id)))return false;
  const m=new URL(sender.url).pathname.match(/^\/post-([1-9]\d*)-[1-9]\d*\/?$/);
  return m?.[1]===id;
}

export function earlyTitleClient(storage,fetcher=globalThis.fetch){
  const inflight=new Map();
  const key=id=>'flowEarlyTitleV1:'+id;
  async function lookup(id){
    const name=key(id);
    const local=await storage.get(name).catch(()=>null);
    const cached=earlyTitleRecord(local?.[name],id);
    if(cached)return {record:cached,cached:true};
    const response=await fetcher('https://api.222556.xyz/v1/posts/'+id+'/early-title',{
      method:'GET',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
      signal:AbortSignal.timeout(8000),headers:{Accept:'application/json'}
    });
    if(response.status!==200)return null;
    const record=earlyTitleRecord(await hotResponse(response,12288),id);
    return record ? {record,cached:false} : null;
  }
  return {
    get(id){
      if(!inflight.has(id))inflight.set(id,lookup(id).catch(()=>null).finally(()=>inflight.delete(id)));
      return inflight.get(id);
    },
    async remember(id,value){
      const record=earlyTitleRecord(value,id);
      if(record)await storage.set({[key(id)]:record});
    }
  };
}
