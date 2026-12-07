import {cbCheckSnapshot} from './bookmark-snapshot.mjs';
// Serialize account-scoped writes across tabs.

export const bookmarkStorageKey=(scope)=>'flowCommentBookmarksV1:'+scope;
const bookmarkId=value=>typeof value==='string'&&/^[1-9]\d{0,15}$/.test(value)&&Number.isSafeInteger(Number(value));
export function bookmarkFields(e){
  if(!e||!['postId','commentId','floor','page'].every(k=>bookmarkId(e[k])))throw Error('评论身份不完整');
  const out=Object.fromEntries(['postId','commentId','floor','page'].map(k=>[k,e[k]]));
  for(const [k,max] of [['title',300],['author',100],['excerpt',180]]){
    if(typeof e[k]!=='string'||!e[k].trim()||Array.from(e[k]).length>max)throw Error('评论摘录不完整');
    out[k]=e[k];
  }
  return out;
}
export function commentBookmarksStore(storage,bodies){
  const checked=new Set();
  let queue=Promise.resolve();
  async function run(op,scope,entry){
    if(!/^https:\/\/(?:www\.)?nodeseek\.com\|[1-9]\d{0,15}$/.test(scope))throw Error('收藏不可用');
    const key=bookmarkStorageKey(scope),raw=(await storage.get(key))[key];
    const state=raw===undefined?{version:1,revision:0,entries:[]}:raw;
    if(state?.version!==1||!Array.isArray(state.entries)||!Number.isSafeInteger(state.revision)||state.revision<0)throw Error('无法读取此版本的收藏');
    if(bodies&&!checked.has(scope)){
      try{await bodies.prune(scope,new Set(state.entries.filter(e=>e.full===1).map(e=>e.postId+':'+e.commentId)));checked.add(scope);}catch{/* Existing text entries stay readable if IndexedDB is temporarily unavailable. */}
    }
    if(op==='get')return state;
    if(!bookmarkId(entry?.postId)||!bookmarkId(entry.commentId))throw Error('评论身份不完整');
    const same=e=>e.postId===entry.postId&&e.commentId===entry.commentId,exists=state.entries.some(same);
    const bodyKey=[scope,entry.postId,entry.commentId];
    if(op==='detail'){
      if(!state.entries.some(e=>same(e)&&e.full===1))throw Error('没有完整快照');
      const snapshot=await bodies.get(bodyKey);if(!snapshot)throw Error('未能读取完整快照');return snapshot;
    }
    let entries;
    if(op==='save'){const value=bookmarkFields(entry);if(exists)return state;if(entry.snapshot){cbCheckSnapshot(entry.snapshot);value.full=1;}entries=[value,...state.entries];}
    else if(op==='remove'){if(!exists)return state;entries=state.entries.filter(e=>!same(e));}
    else throw Error('不支持的收藏操作');
    const next={version:1,revision:state.revision+1,entries};
    if(!Number.isSafeInteger(next.revision))throw Error('收藏不可用');
    if(op==='save'&&entry.snapshot)await bodies.put(bodyKey,entry.snapshot);
    try{await storage.set({[key]:next});}
    catch(error){if(op==='save'&&entry.snapshot){checked.delete(scope);await bodies.remove(bodyKey).catch(()=>{});}throw error;}
    if(op==='remove'&&state.entries.some(e=>same(e)&&e.full===1)){checked.delete(scope);await bodies.remove(bodyKey).catch(()=>{});}
    return next;
  }
  return (op,scope,entry)=>{const job=queue.then(()=>run(op,scope,entry));queue=job.catch(()=>{});return job;};
}
