import {readAppearance} from './appearance-core.mjs';
import {RECENT_HISTORY_KEY,recentEntry,recentEntries} from './recent-history-core.mjs';
export function recentHistoryStore(storage,{now=Date.now}={}){
 let queue=Promise.resolve();
 async function run(type,scope,entry){
  if(!/^https:\/\/(www\.)?nodeseek\.com\|(guest|[1-9]\d{0,15})$/.test(scope||''))throw Error('recent_scope');
  if(!['get','put'].includes(type))throw Error('recent_message');
  if((await readAppearance(storage)).recordRecentHistory===false)return {entries:[],revision:0,disabled:true};
  const raw=(await storage.get(RECENT_HISTORY_KEY))?.[RECENT_HISTORY_KEY];
  // Unknown schemas or malformed containers are never overwritten by a read/write.
  if(raw!==undefined&&(!raw||raw.version!==1||!Number.isSafeInteger(raw.revision)||raw.revision<0||!raw.scopes||typeof raw.scopes!=='object'||Array.isArray(raw.scopes)))throw Error('recent_version');
  const state=raw||{version:1,revision:0,scopes:{}};
  const current=state.scopes[scope];if(current!==undefined&&!Array.isArray(current))throw Error('recent_data');
  const entries=recentEntries(current,now());
  if(type==='get')return {entries,revision:state.revision};
  const value=recentEntry(entry,now());if(!value)throw Error('recent_entry');
  if(Number.isSafeInteger(state.clearedAt)&&value.visitedAt<=state.clearedAt)return {entries,revision:state.revision};
  const previous=entries.find(e=>e.postId===value.postId);
  if(previous&&previous.visitedAt>=value.visitedAt)return {entries,revision:state.revision};
  const next=recentEntries([value,...entries],now()),revision=state.revision+1;
  if(!Number.isSafeInteger(revision))throw Error('recent_revision');
  await storage.set({[RECENT_HISTORY_KEY]:{...state,version:1,revision,scopes:{...state.scopes,[scope]:next}}});
  return {entries:next,revision};
 }
 return {dispatch(type,scope,entry){const job=queue.then(()=>run(type,scope,entry));queue=job.catch(()=>{});return job;}};
}

// Include this patch in the same storage publication as disabling the preference.
export async function recentHistoryClearPatch(storage,now=Date.now){
 const raw=(await storage.get(RECENT_HISTORY_KEY))[RECENT_HISTORY_KEY];
 if(raw!==undefined&&(!raw||raw.version!==1||!Number.isSafeInteger(raw.revision)||raw.revision<0||!raw.scopes||typeof raw.scopes!=='object'||Array.isArray(raw.scopes)))throw Error('recent_version');
 const revision=(raw?.revision||0)+1;if(!Number.isSafeInteger(revision))throw Error('recent_revision');
 return {[RECENT_HISTORY_KEY]:{version:1,revision,scopes:{},clearedAt:now()}};
}
