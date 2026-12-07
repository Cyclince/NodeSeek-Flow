// Fixed public endpoint. No account/session data, arbitrary URLs or client secret.
export const HOT_RANKING_URL='https://api.222556.xyz/v1/rankings.json';
export const HOT_RANKING_CACHE_KEY='flowHotRankingsCacheV1';
const HOT_WINDOWS={realtime:3,daily:24,weekly:168},HOT_MAX_BYTES=262144;
const hotInt=n=>Number.isSafeInteger(n)&&n>=0;
export function validateHotRanking(value,now=Date.now()){
 if(!value||![1,2].includes(value.schema_version)||value.algorithm_version!=='flow-log-age-v1'||value.time_basis!=='first_seen'||typeof value.retained!=='boolean')throw Error('hot_contract');
 if(!/^[a-f0-9]{64}$/.test(value.snapshot_id)||!hotInt(value.revision)||value.revision===0)throw Error('hot_revision');
 for(const key of ['generated_at_ms','evaluated_at_ms','coverage_start_ms'])if(!hotInt(value[key])||!value[key]||value[key]>now+300000)throw Error('hot_time');
 if(value.evaluated_at_ms>value.generated_at_ms||value.coverage_start_ms>value.evaluated_at_ms)throw Error('hot_time_order');
 if(!value.boards||Object.keys(value.boards).sort().join()!=='daily,realtime,weekly')throw Error('hot_boards');
 const boards={};
 for(const [name,hours]of Object.entries(HOT_WINDOWS)){
  const board=value.boards[name];
  if(!board||board.window_hours!==hours||!hotInt(board.candidate_count)||!Array.isArray(board.items)||board.items.length>10)throw Error('hot_board');
  const evaluated=value.schema_version===2?board.evaluated_at_ms:value.evaluated_at_ms;
  if(!hotInt(evaluated)||evaluated<value.coverage_start_ms||evaluated>value.generated_at_ms||(value.schema_version===2&&typeof board.retained!=='boolean'))throw Error('hot_board_time');
  const ids=new Set();
  const items=board.items.map((item,index)=>{
   if(!item||!hotInt(item.post_id)||item.post_id===0||ids.has(item.post_id)||item.rank!==index+1)throw Error('hot_item');ids.add(item.post_id);
   for(const key of ['views','replies','heat','first_seen_at_ms','observed_at_ms','last_public_seen_at_ms'])if(!hotInt(item[key]))throw Error('hot_number');
   if(item.first_seen_at_ms>item.observed_at_ms||item.observed_at_ms>evaluated||item.last_public_seen_at_ms>evaluated||item.last_public_seen_at_ms<item.observed_at_ms||item.first_seen_at_ms<value.coverage_start_ms)throw Error('hot_item_time');
   if(evaluated-item.first_seen_at_ms>=hours*3600000)throw Error('hot_window');
   if(typeof item.title!=='string'||!item.title.trim()||item.title.length>1000||(item.category!==null&&(typeof item.category!=='string'||item.category.length>100)))throw Error('hot_title');
   const restriction={};
   if('read_level' in item||'read_level_observed_at_ms' in item){
    if(!hotInt(item.read_level)||item.read_level>99||!hotInt(item.read_level_observed_at_ms)||item.read_level_observed_at_ms<item.first_seen_at_ms||item.read_level_observed_at_ms>value.generated_at_ms)throw Error('hot_read_level');
    Object.assign(restriction,{read_level:item.read_level,read_level_observed_at_ms:item.read_level_observed_at_ms});
   }
   // Explicit projection: ignore any remote URL/HTML or private extra fields.
   return {post_id:item.post_id,rank:index+1,title:item.title,category:item.category,views:item.views,replies:item.replies,heat:item.heat,first_seen_at_ms:item.first_seen_at_ms,observed_at_ms:item.observed_at_ms,last_public_seen_at_ms:item.last_public_seen_at_ms,...restriction};
  });
  if(board.candidate_count<items.length)throw Error('hot_candidates');
  boards[name]={window_hours:hours,candidate_count:board.candidate_count,items};
  if(value.schema_version===2)Object.assign(boards[name],{evaluated_at_ms:evaluated,retained:board.retained});
 }
 if(value.schema_version===2&&(value.evaluated_at_ms!==Math.min(...Object.values(boards).map(b=>b.evaluated_at_ms))||value.retained!==Object.values(boards).some(b=>b.retained)))throw Error('hot_board_summary');
 return {schema_version:value.schema_version,algorithm_version:value.algorithm_version,snapshot_id:value.snapshot_id,revision:value.revision,generated_at_ms:value.generated_at_ms,evaluated_at_ms:value.evaluated_at_ms,coverage_start_ms:value.coverage_start_ms,time_basis:'first_seen',retained:value.retained,boards};
}
export function hotRankingSender(sender,extensionId){
 if(sender?.id!==extensionId||sender.frameId!==0||!sender.tab)return false;
 try{const url=new URL(sender.url);return url.protocol==='https:'&&['nodeseek.com','www.nodeseek.com'].includes(url.hostname)&&!url.port;}catch{return false;}
}
export async function hotResponse(response,maxBytes=HOT_MAX_BYTES){
 if(!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')||''))throw Error('hot_content_type');
 const length=response.headers.get('content-length');if(length&&Number(length)>maxBytes)throw Error('hot_too_large');
 const reader=response.body?.getReader();
 if(!reader)throw Error('hot_body');
 let size=0;const parts=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes)throw Error('hot_too_large');parts.push(value);}}
 catch(e){await reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.byteLength;}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
export function hotRankingClient(storage,{fetcher=globalThis.fetch,now=Date.now,random=Math.random,timeout=10000}={}){
 let state={snapshot:null,nextRequestAt:0,failures:0},loaded=null,inflight=null;
 async function load(){
  if(!loaded)loaded=(async()=>{try{
   const saved=(await storage.get(HOT_RANKING_CACHE_KEY))[HOT_RANKING_CACHE_KEY];
   if(saved?.version===1){
    try{state.snapshot=validateHotRanking(saved.snapshot,now());}catch{}
    if(hotInt(saved.nextRequestAt))state.nextRequestAt=saved.nextRequestAt;
    if(hotInt(saved.failures))state.failures=Math.min(saved.failures,4);
   }
  }catch{/* In-memory cooldown still applies if local storage is unavailable. */}})();
  await loaded;
 }
 async function save(){try{await storage.set({[HOT_RANKING_CACHE_KEY]:{version:1,...state}});}catch{}}
 const result=()=>({snapshot:state.snapshot,next_request_at_ms:state.nextRequestAt});
 async function request(){
  await load();if(now()<state.nextRequestAt)return result();
  // Persist a reservation before the request, so a worker restart cannot hammer the API.
  state.nextRequestAt=now()+60000;await save();
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);let retry=0;
  try{
   const response=await fetcher(HOT_RANKING_URL,{method:'GET',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',headers:{Accept:'application/json'},signal:controller.signal});
   if(!response.ok){const h=response.headers.get('retry-after');retry=/^\d+$/.test(h||'')?Number(h)*1000:Math.max(0,Date.parse(h||'')-now())||0;throw Error('hot_http');}
   const fresh=validateHotRanking(await hotResponse(response),now());
   if(!state.snapshot||fresh.revision>state.snapshot.revision)state.snapshot=fresh;
   else if(fresh.revision===state.snapshot.revision&&fresh.snapshot_id!==state.snapshot.snapshot_id)throw Error('hot_conflicting_revision');
   state.failures=0;state.nextRequestAt=now()+60000+Math.floor(random()*5000);
  }catch{
   state.failures=Math.min(state.failures+1,4);
   const delay=[60000,120000,300000,600000][state.failures-1];
   state.nextRequestAt=now()+Math.max(retry,delay+Math.floor(random()*5000));
  }finally{clearTimeout(timer);await save();}
  return result();
 }
 return {async cached(){await load();return result();},get(){if(!inflight)inflight=request().finally(()=>{inflight=null;});return inflight;}};
}
