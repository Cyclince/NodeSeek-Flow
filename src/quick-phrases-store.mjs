import {settingsPageSender} from './appearance-core.mjs';
import {quickPhrasesRecord} from './configuration-rules.mjs';
export const QUICK_PHRASES_KEY='flowQuickPhrasesV1';
export const QUICK_PHRASES_LIMIT=200, QUICK_PHRASE_LENGTH=10000;
export function quickPhrasesSender(sender,extensionId){
 if(settingsPageSender(sender,extensionId))return true;
 try{const u=new URL(sender.url);return sender.id===extensionId&&Number.isInteger(sender.tab?.id)&&!sender.tab.incognito&&u.protocol==='https:'&&['nodeseek.com','www.nodeseek.com'].includes(u.host)&&/^\/(?:new-discussion|post-\d+-\d+|notification)\/?$/.test(u.pathname);}catch{return false;}
}
export function quickPhrasesStore(storage,{id=()=>crypto.randomUUID()}={}){
 let queue=Promise.resolve();
 const validText=text=>typeof text==='string'&&!!text.trim()&&text.length<=QUICK_PHRASE_LENGTH;
 const validId=value=>typeof value==='string'&&/^[a-z0-9-]{36}$/.test(value);
 async function run(op,message={}){
  if(!['get','add','edit','delete'].includes(op))throw Error('phrases_operation');
  const raw=(await storage.get(QUICK_PHRASES_KEY))[QUICK_PHRASES_KEY];
  const state=quickPhrasesRecord(raw);
  if(op==='get')return state;
  if(op!=='delete'&&!validText(message.text))throw Error('phrases_text');
  const entries=state.entries.map(e=>({...e})),index=entries.findIndex(e=>e.id===message.id);
  if(op!=='add'&&(index<0||message.baseRevision!==entries[index].revision))throw Error('phrases_conflict');
  if(op!=='delete'&&entries.some(e=>e.id!==(op==='edit'?message.id:null)&&e.text===message.text))throw Error('phrases_duplicate');
  if(op==='add'&&entries.length>=QUICK_PHRASES_LIMIT)throw Error('phrases_capacity');
  const revision=state.revision+1;if(!Number.isSafeInteger(revision))throw Error('phrases_data');
  if(op==='add'){const nextId=id();if(!validId(nextId)||entries.some(e=>e.id===nextId))throw Error('phrases_data');entries.unshift({id:nextId,text:message.text,revision});}
  else if(op==='edit')entries[index]={...entries[index],text:message.text,revision};
  else entries.splice(index,1);
  if(entries.reduce((sum,e)=>sum+e.text.length,0)>500000)throw Error('phrases_capacity');
  const next={version:1,revision,entries};
  await storage.set({[QUICK_PHRASES_KEY]:next});return next;
 }
 return {dispatch(op,message){const result=queue.then(()=>run(op,message));queue=result.catch(()=>{});return result;}};
}
