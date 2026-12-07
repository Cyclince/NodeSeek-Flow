import {SEARCH_RECORDS_KEY,SEARCH_RECORDS_ORIGINS} from './search-records-core.mjs';
import {searchRecordsViewMount} from './search-records-view.mjs';
export function searchRecordsAdapter(api,{backupGeneration}={}){
 const baseline=backupGeneration===undefined?api.storage.local.get('flowBackupGenerationV1').then(v=>v.flowBackupGenerationV1||''):Promise.resolve(backupGeneration);baseline.catch(()=>{});
 async function request(op,payload={}){const backupGeneration=await baseline;const r=await api.runtime.sendMessage({type:'search-records:'+op,...payload,...(op==='get'?{}:{backupGeneration})});if(!r?.ok)throw Error(r?.error||'搜索记录保存失败，请重试');return r.data;}
 return {generation:()=>baseline,get:()=>request('get'),command:request,subscribe(fn){const changed=(c,area)=>{if(area==='local'&&(c[SEARCH_RECORDS_KEY]||c.flowBackupGenerationV1))void fn();};api.storage.onChanged.addListener(changed);return()=>api.storage.onChanged.removeListener(changed);}};
}
export function installSearchRecordsClient(win,api,{isUserEvent}={}){
 if(win!==win.top||!SEARCH_RECORDS_ORIGINS.includes(win.location.origin)||win.__flowSearchRecordsClient)return;
 win.__flowSearchRecordsClient=true;
 const d=win.document,adapter=searchRecordsAdapter(api);let view=null,host=null,token=null,epoch=0,closed=false;
 const send=detail=>win.dispatchEvent(new win.CustomEvent('flow-search-records-result',{detail:JSON.stringify(detail)}));
 const baseline=adapter.generation();
 const pendingPrefix='_flow_search_pending_v1:';
 function pending(){const rows=[];for(let i=0;i<win.localStorage.length;i++){const key=win.localStorage.key(i);if(key?.startsWith(pendingPrefix)){const raw=win.localStorage.getItem(key);try{const v=JSON.parse(raw);if(key===pendingPrefix+v.operation)rows.push({key,raw,...v});}catch{}}}return rows;}
 async function capture(p){
  const result=await api.runtime.sendMessage({type:'search-records:capture',operation:p.operation,value:p.value,backupGeneration:p.backupGeneration});
  if(!result?.ok)throw Error(result?.error||'搜索记录保存失败，请重试');
  if(win.localStorage.getItem(p.key)===p.raw)win.localStorage.removeItem(p.key);
  return result.data;
 }
 function clear(){epoch++;view?.dispose();view=null;host?.replaceChildren();host=null;token=null;}
 async function receive(event){
  let m;try{m=JSON.parse(event.detail);}catch{return;}
  if(closed||!m||typeof m.token!=='string'||!/^[a-z0-9-]{36}$/.test(m.token))return;
  if(m.type==='closed'){if(m.token===token)clear();return;}
  if(m.type==='capture'){
   if(m.token!==token)return;const p=pending().find(p=>p.operation===m.operation);if(!p)return;
   try{await capture(p);}catch(e){send({type:'error',token,message:e.message});}return;
  }
  if(m.type!=='ready')return;
  const nodes=d.querySelectorAll('.search-overlay [data-flow-search-owner]');if(nodes.length!==1||nodes[0].dataset.flowSearchOwner!==m.token)return;
  if(token===m.token)return;clear();host=nodes[0];token=m.token;const current=++epoch;
  try{
   const documentGeneration=await baseline;send({type:'baseline',token:m.token,backupGeneration:documentGeneration});
   const initial=await adapter.get();
   let data=await adapter.command('import',{records:m.records,categories:m.categories});
   for(const p of pending())if((p.backupGeneration||'')===initial.backupGeneration)data=await capture(p);
   if(current!==epoch||!host?.isConnected)return;
   const currentToken=token;
   const componentAdapter={...adapter,get:async()=>{const value=await adapter.get();if(token===currentToken)send({type:'snapshot',token:currentToken,data:value});return value;},command:async(...args)=>{const value=await adapter.command(...args);if(token===currentToken)send({type:'snapshot',token:currentToken,data:value});return value;}};
   view=searchRecordsViewMount(host,{adapter:componentAdapter,isUserEvent,onPick:r=>send({type:'pick',token:currentToken,record:r})});
   if(await view.ready&&current===epoch){send({type:'snapshot',token:currentToken,data});send({type:'mounted',token:currentToken});}
  }catch(e){if(current===epoch)send({type:'error',token,message:e.message});}
 }
 win.addEventListener('flow-search-records-native',receive);
 function hide(){closed=true;clear();}
 function show(){closed=false;win.dispatchEvent(new win.Event('flow-search-records-probe'));}
 win.addEventListener('pagehide',hide);win.addEventListener('pageshow',show);show();
 return {destroy(){hide();win.removeEventListener('flow-search-records-native',receive);win.removeEventListener('pagehide',hide);win.removeEventListener('pageshow',show);}};
}
