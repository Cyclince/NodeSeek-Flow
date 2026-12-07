import {hotResponse} from './hot-ranking-client.mjs';
export const RULINGS_CACHE_KEY='flowRulingsCacheV1';
const rulingsId=v=>Number.isSafeInteger(v)&&v>0;
const rulingsFilters=['all','reward','penalty','other'];
const rulingsText=(v,n=10000)=>typeof v==='string'&&v.length<=n;
const rulingsMaybeText=v=>v===null||rulingsText(v);
export function rulingsPayload(v,uid,filter){
 const bad=()=>{throw Error('rulings_data');};
 if(v?.schema!==1||v.memberId!==Number(uid)||v.filter!==filter||!/^([a-f0-9]{64})$/.test(v.memberRevision)||!v.counts||!Array.isArray(v.items)||v.items.length>50||!(v.nextCursor===null||typeof v.nextCursor==='string'&&/^[A-Za-z0-9_-]{1,600}\.[A-Za-z0-9_-]{43}$/.test(v.nextCursor)))bad();
 for(const k of rulingsFilters)if(!Number.isSafeInteger(v.counts[k])||v.counts[k]<0)bad();
 if(v.counts.reward+v.counts.penalty+v.counts.other>v.counts.all||v.items.length>v.counts[filter]||v.nextCursor&&v.items.length!==50)bad();
 const seen=new Set();let previous=null;
 for(const r of v.items){
  if(!rulingsId(r.id)||seen.has(r.id)||!Number.isSafeInteger(r.createdAtMs)||r.createdAtMs<=0||r.createdAtMs>8640000000000000||!rulingsId(r.admin?.id)||!rulingsText(r.admin.name,200)||!rulingsMaybeText(r.reason)||!rulingsMaybeText(r.newTitle)||!rulingsMaybeText(r.fallbackText)||typeof r.displayIncomplete!=='boolean')bad();
  if(r.category!==null&&(!['reward','penalty','other'].includes(r.category?.key)||!rulingsText(r.category.label,20)))bad();
  if(filter!=='all'&&r.category?.key!==filter)bad();
  if(previous&&(r.createdAtMs>previous.createdAtMs||r.createdAtMs===previous.createdAtMs&&r.id>=previous.id))bad();
  previous=r;seen.add(r.id);
  if(!Array.isArray(r.actionGroups)||r.actionGroups.length>10||!Array.isArray(r.effects)||r.effects.length>2)bad();
  for(const g of r.actionGroups){if(!['post','account','comment','content'].includes(g.key)||!rulingsText(g.label,20)||!Array.isArray(g.actions)||g.actions.length>20)bad();for(const a of g.actions)if(!rulingsText(a.code,100)||!rulingsText(a.text,500))bad();}
  const kinds=new Set();for(const e of r.effects){if(!['coin','stardust'].includes(e.kind)||kinds.has(e.kind)||!Number.isFinite(e.value)||Math.abs(e.value)>Number.MAX_SAFE_INTEGER||e.value===0||!rulingsText(e.text,40)||!rulingsText(e.unit,20))bad();kinds.add(e.kind);}
  if(r.links?.record!=='https://www.nodeseek.com/ruling#/id-'+r.id||!(r.links.post===null||/^https:\/\/www\.nodeseek\.com\/post-[1-9]\d{0,15}-1$/.test(r.links.post)&&rulingsId(Number(r.links.post.match(/post-(\d+)/)[1]))))bad();
 }
 return v;
}
export function rulingsScope(sender,extensionId,account){
 if(sender?.id!==extensionId||sender.frameId!==0||!Number.isInteger(sender.tab?.id)||!(account==='guest'||typeof account==='string'&&/^[1-9]\d{0,15}$/.test(account)&&rulingsId(Number(account))))return null;
 try{const u=new URL(sender.url);if(u.protocol!=='https:'||!['nodeseek.com','www.nodeseek.com'].includes(u.hostname)||u.port||u.username||u.password||sender.origin&&sender.origin!==u.origin)return null;return [u.origin, sender.tab.incognito?'private':'normal',account].join('|');}catch{return null;}
}
export function rulingsClient(storage,{fetcher=globalThis.fetch,now=Date.now,timeout=10000}={}){
 const cache=new Map(),inflight=new Map(),cooldowns=new Map();let loaded=null,write=Promise.resolve(),epoch=0;
 const bytes=value=>new TextEncoder().encode(JSON.stringify(value)).byteLength;
 const ttl=entry=>entry.cursor?120000:entry.data.counts.all?300000:60000;
 function trim(){for(const [k,v] of cache)if(now()-v.at>900000)cache.delete(k);let size=0;for(const [k,v] of [...cache].reverse()){size+=bytes([k,v]);if(size>1048576)cache.delete(k);}while(cache.size>100)cache.delete(cache.keys().next().value);}
 function save(){trim();for(const [k,v] of cooldowns)if(v<=now())cooldowns.delete(k);if(!storage)return;const waits=[...cooldowns].filter(([k])=>!k.includes('|private|')).slice(-100);const entries=[...cache].filter(([k,e])=>!k.includes('|private|')&&!e.cursor);write=write.catch(()=>{}).then(()=>storage.set({[RULINGS_CACHE_KEY]:{version:1,entries,cooldowns:waits}})).catch(()=>{});}
 async function load(){if(!loaded)loaded=(async()=>{const token=epoch;try{const saved=(await storage?.get(RULINGS_CACHE_KEY))?.[RULINGS_CACHE_KEY];if(token!==epoch||saved?.version!==1||!Array.isArray(saved.entries)||saved.entries.length>100||bytes(saved)>1048576)return;for(const [k,at] of Array.isArray(saved.cooldowns)?saved.cooldowns.slice(-100):[]){if(typeof k==='string'&&/^https:\/\/(www\.)?nodeseek\.com\|normal\|(guest|[1-9]\d*)$/.test(k)&&Number.isSafeInteger(at)&&at>now()&&at<=8640000000000000)cooldowns.set(k,at);}for(const pair of saved.entries){try{const [k,e]=pair;if(typeof k!=='string'||k.includes('|private|')||e.cursor||!Number.isFinite(e.at)||e.at>now()||now()-e.at>900000||!/^https:\/\/(www\.)?nodeseek\.com\|normal\|(guest|[1-9]\d*)\|[1-9]\d*\|(all|reward|penalty|other)\|$/.test(k))continue;const [,,,uid,filter]=k.split('|');rulingsPayload(e.data,uid,filter);cache.set(k,e);}catch{}}trim();}catch{}})();await loaded;}
 async function get(scope,{uid,category='all',cursor=null,fresh=false}={}){
  if(typeof uid!=='string'||!/^[1-9]\d{0,15}$/.test(uid)||!rulingsId(Number(uid))||!rulingsFilters.includes(category)||!(cursor===null||typeof cursor==='string'&&cursor.length<=700))throw Error('rulings_request');
  await load();const key=[scope,uid,category,cursor||''].join('|'),old=cache.get(key);
  if(!fresh&&old&&now()-old.at<ttl(old)){cache.delete(key);cache.set(key,old);return {page:old.data,cached:true};}
  if(inflight.has(key))return inflight.get(key);
  const until=cooldowns.get(scope)||0;if(until>now())throw Object.assign(Error('rulings_wait'),{retryAt:until});
  const token=epoch;
  const job=Promise.resolve().then(async()=>{try{
   const params=new URLSearchParams({category});if(cursor)params.set('cursor',cursor);
   const headers={Accept:'application/json'};if(old?.etag)headers['If-None-Match']=old.etag;
   const response=await fetcher('https://api.222556.xyz/v1/rulings/members/'+uid+'?'+params,{method:'GET',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(timeout),headers});
   if(response.status===409||response.status===400&&cursor){for(const k of cache.keys())if(k.startsWith(scope+'|'+uid+'|'))cache.delete(k);save();throw Error('rulings_revision');}
   if([429,503].includes(response.status)){
    const raw=response.headers.get('retry-after'),seconds=/^\d+$/.test(raw||'')?Number(raw):null,date=raw?Date.parse(raw):NaN;
    const delay=Number.isFinite(seconds)?seconds*1000:Number.isFinite(date)?date-now():60000;const retryAt=Math.min(8640000000000000,now()+Math.max(1000,Number.isSafeInteger(delay)?delay:60000));cooldowns.set(scope,retryAt);save();throw Object.assign(Error('rulings_wait'),{retryAt});
   }
   let data;
   if(response.status===304&&old)data=old.data;
   else if(response.status===200)data=rulingsPayload(await hotResponse(response,2*1024*1024),uid,category);
   else throw Error('rulings_unavailable');
   if(token===epoch){for(const [k,e] of cache)if(k.startsWith(scope+'|'+uid+'|')&&e.data.memberRevision!==data.memberRevision)cache.delete(k);cache.delete(key);cache.set(key,{data,at:now(),etag:response.headers.get('etag')||old?.etag||'',cursor});save();}
   return {page:data,cached:false};
  }catch(error){if(!['rulings_revision','rulings_wait','rulings_data'].includes(error.message))error=Error('rulings_unavailable');throw error;}finally{if(inflight.get(key)===job)inflight.delete(key);}});
  inflight.set(key,job);return job;
 }
 return {get,clear(){epoch++;cache.clear();cooldowns.clear();loaded=Promise.resolve();save();}};
}
