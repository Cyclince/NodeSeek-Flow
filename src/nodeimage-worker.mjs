// Credentials use a private local store, separate from settings and backups.
export const NI_LIMIT = 8 * 1024 * 1024;
const NI_API = 'https://api.nodeimage.com/api/';
const NI_TYPES = {'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/gif':'gif','image/avif':'avif'};
export function niKey(value){return typeof value==='string' && /^[\x21-\x7e]{16,512}$/.test(value) ? value : null;}
export function niDirect(value){
  try {const u=new URL(value);if(u.protocol!=='https:'||u.port||u.username||u.password||/[\s<>\\]/.test(value)||!/(^|\.)nodeimage\.com$/i.test(u.hostname))return null;return u.href.replaceAll('(','%28').replaceAll(')','%29');} catch{return null;}
}
export function nodeImageCredentialDB(factory){
  let opening;
  function db(){return opening??=new Promise((resolve,reject)=>{
    const q=factory.open('flowNodeImageCredentialsV1',1);
    q.onupgradeneeded=()=>q.result.createObjectStore('credentials');
    q.onerror=()=>{opening=null;reject(Error('NodeImage credential storage unavailable'));};
    q.onsuccess=()=>{const d=q.result;d.onversionchange=()=>{d.close();opening=null;};resolve(d);};
  });}
  async function tx(mode,run){const d=await db();return new Promise((resolve,reject)=>{
    const t=d.transaction('credentials',mode),q=run(t.objectStore('credentials'));
    t.oncomplete=()=>resolve(q.result);t.onabort=()=>reject(Error('NodeImage credential storage unavailable'));
  });}
  return {get:scope=>tx('readonly',s=>s.get(scope)),put:(scope,value)=>tx('readwrite',s=>s.put(value,scope)),remove:scope=>tx('readwrite',s=>s.delete(scope))};
}
export function nodeImageWorker({credentials,session,request=fetch,transport,clock=Date.now}){
  const used=new Map(),queues=new Map();
  const legacy=scope=>'flowNiSession:'+scope;
  const serial=(scope,run)=>{const previous=queues.get(scope)||Promise.resolve(),next=previous.then(run);const settled=next.catch(()=>{});queues.set(scope,settled);void settled.then(()=>{if(queues.get(scope)===settled)queues.delete(scope);});return next;};
  async function store(scope,key){
    // Base64 hides the literal value; it is not encryption.
    await credentials.put(scope,{version:1,encoded:btoa(key)});
    await session?.remove(legacy(scope));
  }
  async function load(scope){
    const saved=await credentials.get(scope);
    if(saved!==undefined){
      if(saved?.version!==1||typeof saved.encoded!=='string')return null;
      try{const value=atob(saved.encoded);return btoa(value)===saved.encoded?niKey(value):null;}catch{return null;}
    }
    const key=niKey((await session?.get(legacy(scope)))?.[legacy(scope)]);
    if(key)await store(scope,key);
    return key;
  }
  const read=scope=>serial(scope,()=>load(scope));
  async function save(scope,value){const key=niKey(value);if(!key)throw Error('key');await serial(scope,()=>store(scope,key));}
  async function auto(scope){
    let r;try{r=await request(NI_API+'user/api-key',{credentials:'include',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});}catch{throw Error('connect');}
    if(!r.ok)throw Error(r.status===401||r.status===403?'login':'connect');
    const value=await r.json().catch(()=>null);
    if(!niKey(value?.api_key))throw Error('login');
    await save(scope,value.api_key);
  }
  async function upload(scope,source,m,valid=async()=>true){
    const key=await read(scope);if(!key)throw Error('auth');
    if(!Object.hasOwn(NI_TYPES,m.mime)||typeof m.bytes!=='string'||!Number.isSafeInteger(m.size)||m.size<=0||m.size>NI_LIMIT||m.bytes.length!==4*Math.ceil(m.size/3)||!/^[-a-f\d]{36}$/i.test(m.id))throw Error('file');
    let raw;try{raw=atob(m.bytes);}catch{throw Error('file');}if(raw.length!==m.size)throw Error('file');
    const k=scope+'|'+source+'|'+m.id, now=clock();
    for(const [id,t] of used)if(t<now-300000)used.delete(id);
    if(used.has(k))throw Error('duplicate');
    used.set(k,now);
    const {status,success,url:direct}=await transport({key,mime:m.mime,bytes:m.bytes,valid});
    if([401,403].includes(status)){
      await serial(scope,async()=>{if(await load(scope)===key){await credentials.remove(scope);await session?.remove(legacy(scope));}});
      throw Error('auth');
    }
    if(status===429)throw Error('limit');
    if(status<200||status>=300)throw Error('http_'+status);
    const url=niDirect(direct);
    if(success===false)throw Error('declined');
    if(!url)throw Error('no_link');
    return {url};
  }
  return {read,save,auto,upload};
}
