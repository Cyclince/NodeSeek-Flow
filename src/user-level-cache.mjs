// public level + optional registration timestamp, never full profiles.
export const LEVEL_CACHE_KEY='nseUserLevelCache';
export function levelCacheScope(sender,extensionId,account){
  if(sender?.id!==extensionId||typeof account!=='string'||!(account==='guest'||/^[1-9]\d{0,15}$/.test(account))||(account!=='guest'&&!Number.isSafeInteger(Number(account))))return null;
  try{const u=new URL(sender.url);return u.protocol==='https:'&&['nodeseek.com','www.nodeseek.com'].includes(u.hostname)&&!u.port?u.origin+'|'+account:null;}catch{return null;}
}
export function userLevelCache(storage,{now=Date.now,limit=300,token=()=>crypto.randomUUID(),enabled=async()=>true}={}){
  let state=null,queue=Promise.resolve();
  const validScope=s=>typeof s==='string'&&/^https:\/\/(www\.)?nodeseek\.com\|(guest|[1-9]\d{0,15})$/.test(s);
  const valid=e=>Array.isArray(e)&&[3,4].includes(e.length)&&(e.length===3||e[3]===null||(Number.isSafeInteger(e[3])&&e[3]>=946684800000&&e[3]<=now()))&&typeof e[0]==='string'&&/^[1-9]\d*$/.test(e[0])&&Number.isSafeInteger(Number(e[0]))&&Number.isInteger(e[1])&&e[1]>=0&&e[1]<=6&&Number.isSafeInteger(e[2])&&e[2]>=0&&e[2]<=now();
  function prune(){
    const all=[];
    for(const [scope,item]of state){item.entries=item.entries.filter(valid);for(const e of item.entries)all.push([scope,e]);}
    const keep=new Set(all.sort((a,b)=>b[1][2]-a[1][2]).slice(0,limit).map(([s,e])=>s+'|'+e[0]));
    for(const [scope,item]of state)item.entries=item.entries.filter(e=>keep.has(scope+'|'+e[0]));
    while(state.size>8)state.delete(state.keys().next().value);
  }
  async function load(){
    if(state)return;state=new Map();
    try{const raw=(await storage?.get(LEVEL_CACHE_KEY))?.[LEVEL_CACHE_KEY];
      if([1,2].includes(raw?.version)&&Array.isArray(raw.scopes)&&raw.scopes.length<=8)for(const item of raw.scopes){
        if(!validScope(item.scope)||typeof item.token!=='string'||item.token.length>80||!Array.isArray(item.entries)||item.entries.length>limit)continue;
        const unique=new Map(item.entries.filter(valid).map(e=>[e[0],e]));state.set(item.scope,{token:item.token,entries:[...unique.values()]});
      }
    }catch{/* Local storage unavailable: retain bounded worker memory. */}
    prune();
  }
  async function save(){prune();try{await storage?.set({[LEVEL_CACHE_KEY]:{version:2,scopes:[...state].map(([scope,v])=>({scope,...v}))}});}catch{/* No persistent fallback or site storage. */}}
  async function run(type,scope,request={}){
    await load();
    if(type==='clear-all'){state.clear();await save();return {};}
    if(!validScope(scope))throw Error('level_scope');
    if(type==='clear'){state.delete(scope);await save();return {};}
    if(!await enabled()){state.clear();await save();throw Error('levels_disabled');}
    prune();
    if(type==='peek')return state.get(scope)?.entries.find(e=>e[0]===request.id)||null;
    if(type==='get'){
      let item=state.get(scope);if(!item){item={token:token(),entries:[]};state.set(scope,item);await save();}
      return structuredClone(item);
    }
    if(type==='put'){
      const item=state.get(scope);
      if(!item||request.token!==item.token)return {accepted:false};
      if(!Array.isArray(request.entries)||request.entries.length>limit||!request.entries.every(valid))throw Error('level_entries');
      const merged=new Map(item.entries.map(e=>[e[0],e]));
      for(const e of request.entries){const previous=merged.get(e[0]);if(!previous||previous[2]<=e[2])merged.set(e[0],e[3]==null&&previous?.[3]!=null?[...e.slice(0,3),previous[3]]:[...e]);}
      item.entries=[...merged.values()];await save();return {accepted:true};
    }
    throw Error('level_message');
  }
  return {dispatch(type,scope,request){const job=queue.then(()=>run(type,scope,request));queue=job.catch(()=>{});return job;}};
}
