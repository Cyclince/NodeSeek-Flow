import {listFiltersRecord,listFiltersScopeValid} from './configuration-rules.mjs';
import {LIST_FILTERS_KEY,LIST_FILTERS_LIMITS,lfUid,lfParse,lfExpired,lfDeadline,lfSameRule} from './list-filters-core.mjs';
export function listFiltersStore(storage,{now=()=>Date.now(),id=()=>crypto.randomUUID()}={}){
 let queue=Promise.resolve();
 const scopeValid=listFiltersScopeValid;
 const integer=n=>Number.isSafeInteger(n)&&n>=0,uuid=s=>typeof s==='string'&&/^[a-z0-9-]{36}$/.test(s);
 const text=(v,n)=>typeof v==='string'&&v.length<=n&&!/[\u0000-\u001f\u007f]/.test(v);
 const empty=revision=>({keywordEnabled:false,enabledRevision:revision,blockedPosts:[],titleRules:[]});
 async function run(op,scope,message={},current=async()=>true){
  if(!scopeValid(scope))throw Error('filters_sender');
  if(!['get','toggle','block','unblock','add-rule','edit-rule','renew-rule','delete-rule'].includes(op))throw Error('filters_operation');
  const raw=(await storage.get(LIST_FILTERS_KEY))[LIST_FILTERS_KEY];
  const state=listFiltersRecord(raw);
  const s=state.scopes[scope]||empty(state.revision),result=()=>({revision:state.revision,...s});
  if(op==='get')return result();
  const editingOriginal=op==='edit-rule'?s.titleRules.find(r=>r.id===message.id):null;
  const revision=state.revision+1;if(!integer(revision))throw Error('filters_data');
  if(op==='toggle'){
   if(typeof message.enabled!=='boolean')throw Error('filters_data');if(message.baseRevision!==s.enabledRevision)throw Error('filters_conflict');s.keywordEnabled=message.enabled;s.enabledRevision=revision;
  }else if(op==='block'||op==='unblock'){
   if(!lfUid(message.postId))throw Error('filters_post');const previous=s.blockedPosts.find(p=>p.postId===message.postId);
   if(message.baseRevision!==(previous?.revision||0))throw Error('filters_conflict');
   if(op==='block'){
    if(previous)return result();if(s.blockedPosts.length>=LIST_FILTERS_LIMITS.posts)throw Error('filters_post_capacity');
    const title=message.title?.trim(),authorName=message.authorName||'',category=message.category||'';
    if(!text(title,500)||!title||!text(authorName,100)||!text(category,100))throw Error('filters_post');
    s.blockedPosts.unshift({postId:message.postId,title,authorName,category,createdAt:now(),revision});
   }else{if(!previous)throw Error('filters_conflict');s.blockedPosts=s.blockedPosts.filter(p=>p!==previous);}
  }else{
   const previous=s.titleRules.find(r=>r.id===message.id),renew=op==='renew-rule',add=op==='add-rule';
   if(!add&&(!previous||message.baseRevision!==previous.revision))throw Error('filters_conflict');
   if(op==='delete-rule')s.titleRules=s.titleRules.filter(r=>r!==previous);
   else{
    if(!add&&!renew&&lfExpired(previous,now()))throw Error('filters_expired');
    if(renew&&!lfExpired(previous,now()))throw Error('filters_conflict');
    const parsed=lfParse(message.expression,message.caseSensitive);
    const duplicate=s.titleRules.find(r=>r!==previous&&lfSameRule(r,parsed));if(duplicate)throw Error(lfExpired(duplicate,now())?'filters_duplicate_expired':'filters_duplicate');
    if(add&&s.titleRules.length>=LIST_FILTERS_LIMITS.rules)throw Error('filters_rule_capacity');
    if((add||renew)&&message.duration==='keep')throw Error('filters_duration');
    const rule={id:previous?.id||id(),...parsed,createdAt:previous?.createdAt??now(),expiresAt:lfDeadline(message.duration,message.hours,previous,now()),revision};
    if(!uuid(rule.id)||add&&s.titleRules.some(r=>r.id===rule.id))throw Error('filters_data');
    if(add||renew){s.titleRules=s.titleRules.filter(r=>r!==previous);s.titleRules.unshift(rule);s.keywordEnabled=true;s.enabledRevision=revision;}
    else s.titleRules=s.titleRules.map(r=>r===previous?rule:r);
   }
  }
  if(op==='edit-rule'&&editingOriginal&&lfExpired(editingOriginal,now()))throw Error('filters_expired');
  if(!await current())throw Error('filters_sender');
  state.revision=revision;state.scopes[scope]=s;listFiltersRecord(state);await storage.set({[LIST_FILTERS_KEY]:state});return result();
 }
 return {dispatch(op,scope,message,current){const job=queue.then(()=>run(op,scope,message,current));queue=job.catch(()=>{});return job;}};
}
