import {tagSourceChanges} from './user-tag-sources-core.mjs';
import {USER_TAGS_KEY,USER_TAGS_MAX_USERS,tagValues,tagPerson,tagStoredEntry} from './user-tags-core.mjs';
export function userTagsStore(storage,{now=Date.now}={}){
 let queue=Promise.resolve();
 async function run(type,scope,message={}){
  if(!/^https:\/\/(www\.)?nodeseek\.com\|[1-9]\d{0,15}$/.test(scope||''))throw Error('tags_scope');
  if(!['get','put'].includes(type))throw Error('tags_message');
  const raw=(await storage.get(USER_TAGS_KEY))?.[USER_TAGS_KEY];
  if(raw!==undefined&&(!raw||raw.version!==1||!Number.isSafeInteger(raw.revision)||raw.revision<0||!raw.scopes||typeof raw.scopes!=='object'||Array.isArray(raw.scopes)))throw Error('tags_version');
  const state=raw||{version:1,revision:0,scopes:{}};
  const rows=state.scopes[scope]??[];if(!Array.isArray(rows)||rows.length>USER_TAGS_MAX_USERS)throw Error('tags_data');
  const entries=rows.map(v=>tagStoredEntry(v,state.revision));if(new Set(entries.map(e=>e.uid)).size!==entries.length)throw Error('tags_data');
  if(type==='get')return {entries,revision:state.revision};
  const person=tagPerson(message.person),tags=tagValues(message.tags),previous=entries.find(e=>e.uid===person.uid);
  // Merge different users; reject stale writes to the same user.
  if(!Number.isSafeInteger(message.baseRevision)||message.baseRevision<0||message.baseRevision!==(previous?.revision||0))throw Error('tags_conflict');
  if(!previous&&entries.length>=USER_TAGS_MAX_USERS)throw Error('tags_capacity');
  const revision=state.revision+1;if(!Number.isSafeInteger(revision))throw Error('tags_revision');
  const updatedAt=now();if(!Number.isSafeInteger(updatedAt)||updatedAt<1)throw Error('tags_time');
  // Keep an empty revision tombstone so a delayed pre-delete draft cannot resurrect labels.
  const tagSources=tagSourceChanges(previous,tags,message,updatedAt,scope.split('|')[0]);
  const entry={...previous,...(tags.length?person:{uid:person.uid,name:'',avatar:''}),tags,revision,updatedAt,...(tagSources===undefined?{}:{tagSources})};
  const next=rows.filter(e=>e.uid!==entry.uid);next.push(entry);
  await storage.set({[USER_TAGS_KEY]:{...state,revision,scopes:{...state.scopes,[scope]:next}}});
  return {entries:next,revision};
 }
 return {dispatch(type,scope,message){const job=queue.then(()=>run(type,scope,message));queue=job.catch(()=>{});return job;}};
}
