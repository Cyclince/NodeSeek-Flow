import {LIST_FILTERS_LIMITS,lfUid,lfCompile,lfSameRule} from './list-filters-core.mjs';

// These validators are shared by normal editing and configuration migration.
export function configurationObject(value,keys){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!keys.includes(k)))throw Error('配置包含未知字段，请使用兼容版本的 NodeSeek Flow');
 return value;
}
const configInteger=n=>Number.isSafeInteger(n)&&n>=0;
const configUUID=s=>typeof s==='string'&&/^[a-z0-9-]{36}$/.test(s);
const configText=(s,n)=>typeof s==='string'&&s.length<=n&&!/[\u0000-\u001f\u007f]/.test(s);
export const listFiltersScopeValid=s=>typeof s==='string'&&/^https:\/\/(?:www\.)?nodeseek\.com\|(?:guest|[1-9]\d{0,15})$/.test(s);
export function listFiltersRecord(raw){
 const state=raw===undefined?{version:1,revision:0,scopes:{}}:structuredClone(raw);
 configurationObject(state,['version','revision','scopes']);
 if(state.version!==1||!configInteger(state.revision)||!state.scopes||typeof state.scopes!=='object'||Array.isArray(state.scopes)||Object.keys(state.scopes).length>100)throw Error('filters_data');
 for(const [key,s]of Object.entries(state.scopes)){
  if(!listFiltersScopeValid(key))throw Error('filters_data');
  configurationObject(s,['keywordEnabled','enabledRevision','blockedPosts','titleRules']);
  if(typeof s.keywordEnabled!=='boolean'||!configInteger(s.enabledRevision)||s.enabledRevision>state.revision||!Array.isArray(s.blockedPosts)||!Array.isArray(s.titleRules)||s.blockedPosts.length>LIST_FILTERS_LIMITS.posts||s.titleRules.length>LIST_FILTERS_LIMITS.rules)throw Error('filters_data');
  for(const p of s.blockedPosts){
   configurationObject(p,['postId','title','authorName','category','createdAt','revision']);
   if(!lfUid(p.postId)||!configText(p.title,500)||!p.title.trim()||!configText(p.authorName,100)||!configText(p.category,100)||!configInteger(p.createdAt)||!configInteger(p.revision)||p.revision<1||p.revision>state.revision)throw Error('filters_data');
  }
  for(const r of s.titleRules){
   configurationObject(r,['id','kind','value','caseSensitive','createdAt','expiresAt','revision']);
   if(!configUUID(r.id)||!['plain','regex'].includes(r.kind)||!configText(r.value,512)||!r.value.trim()||typeof r.caseSensitive!=='boolean'||!(r.expiresAt===null||configInteger(r.expiresAt))||!configInteger(r.createdAt)||!configInteger(r.revision)||r.revision<1||r.revision>state.revision)throw Error('filters_data');
   lfCompile(r);
  }
  if(new Set(s.blockedPosts.map(p=>p.postId)).size!==s.blockedPosts.length||new Set(s.titleRules.map(r=>r.id)).size!==s.titleRules.length||s.titleRules.some((r,i)=>s.titleRules.slice(0,i).some(a=>lfSameRule(a,r))))throw Error('filters_data');
 }
 return state;
}
export function quickPhrasesRecord(raw){
 const state=raw===undefined?{version:1,revision:0,entries:[]}:structuredClone(raw);
 configurationObject(state,['version','revision','entries']);
 if(state.version!==1||!configInteger(state.revision)||!Array.isArray(state.entries)||state.entries.length>200)throw Error('phrases_data');
 for(const e of state.entries){configurationObject(e,['id','text','revision']);if(!configUUID(e.id)||typeof e.text!=='string'||!e.text.trim()||e.text.length>10000||!configInteger(e.revision)||e.revision<1||e.revision>state.revision)throw Error('phrases_data');}
 if(new Set(state.entries.map(e=>e.id)).size!==state.entries.length||new Set(state.entries.map(e=>e.text)).size!==state.entries.length||state.entries.reduce((n,e)=>n+e.text.length,0)>500000)throw Error('phrases_data');
 return state;
}
