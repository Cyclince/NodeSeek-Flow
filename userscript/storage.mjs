import {cloneValue} from './clone.mjs';

// Safari may change the enumeration order of object keys on a storage round trip.
const storageJSON=value=>JSON.stringify(value,(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)
 ?Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]]))
 :item);
const sameStorageValue=(a,b)=>storageJSON(a)===storageJSON(b);
export function flowEvent(){
 const listeners=new Set();
 return {addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn),hasListener:fn=>listeners.has(fn),
  emit:(...args)=>{for(const fn of [...listeners])fn(...args);},listeners:()=>[...listeners]};
}

// Stay can move the broker from the editor to the authorization tab.
// Keep only the expiring connection record across those broker instances.
export function stayNodeImageSession(session,gm){
 const name='flowNiTicket',key='nsf-us-v1:nodeimage-ticket';
 return {
  async get(keys){
   if(keys!==name)return session.get(keys);
   const record=await gm.getValue(key);
   return record?.expires>Date.now()?{[name]:record}:{};
  },
  set(patch){
   return Object.hasOwn(patch,name)?gm.setValue(key,patch[name]):session.set(patch);
  },
  remove(keys){
   return keys===name?gm.deleteValue(key):session.remove(keys);
  },
 };
}

export function userscriptStorage(gm,{prefix='nsf-us-v1:',changed=flowEvent()}={}){
 const root=prefix+'local',clone=value=>value===undefined?undefined:cloneValue(value);
 const check=value=>{if(!value||value.schema!==1||!value.data||typeof value.data!=='object'||Array.isArray(value.data))throw Error('油猴存储格式不受支持，请保留数据');return value.data;};
 const read=async()=>{const raw=await gm.getValue(root);return raw===undefined?{}:check(raw);};
 const select=(all,keys)=>keys===null||keys===undefined?clone(all):Object.fromEntries((typeof keys==='string'?[keys]:Array.isArray(keys)?keys:Object.keys(keys)).filter(k=>Object.hasOwn(all,k)||!Array.isArray(keys)&&typeof keys==='object').map(k=>[k,clone(Object.hasOwn(all,k)?all[k]:keys[k])]));
 let tail=Promise.resolve();
 const serial=fn=>{const next=tail.then(fn);tail=next.catch(()=>{});return next;};
 const listener=gm.addValueChangeListener(root,(_key,oldValue,newValue)=>{
  try{const before=oldValue===undefined?{}:check(oldValue),after=newValue===undefined?{}:check(newValue),changes={};
   for(const key of new Set([...Object.keys(before),...Object.keys(after)]))if(!sameStorageValue(before[key],after[key]))changes[key]={oldValue:clone(before[key]),newValue:clone(after[key])};
   if(Object.keys(changes).length)changed.emit(changes,'local');
  }catch{changed.emit({flowUserscriptStorageError:{newValue:true}},'local');}
 });
 const local={get:async keys=>select(await read(),keys),set:patch=>serial(async()=>{
  if(!patch||typeof patch!=='object'||Array.isArray(patch))throw Error('存储写入无效');
  const data={...await read(),...clone(patch)};await gm.setValue(root,{schema:1,data});
  const actual=await read();for(const key of Object.keys(patch))if(!sameStorageValue(actual[key],patch[key]))throw Error('油猴数据写入校验失败');
 }),remove:keys=>serial(async()=>{const data=await read();for(const k of typeof keys==='string'?[keys]:keys)delete data[k];await gm.setValue(root,{schema:1,data});})};
 let memory={};
 const session={get:async keys=>select(memory,keys),set:async patch=>{const changes={};for(const [key,value]of Object.entries(patch)){changes[key]={oldValue:clone(memory[key]),newValue:clone(value)};memory[key]=clone(value);}changed.emit(changes,'session');},remove:async keys=>{for(const k of typeof keys==='string'?[keys]:keys)delete memory[k];}};
 return {local,session,onChanged:changed,dispose:()=>{memory={};gm.removeValueChangeListener(listener);}};
}

// A single broker owns these stores; the forum cannot access GM values.
export function userscriptBodies(gm,prefix='nsf-us-v1:'){
 const root=prefix+'bodies';
 let tail=Promise.resolve();
 const serial=fn=>{const next=tail.then(fn);tail=next.catch(()=>{});return next;};
 const read=async()=>{const raw=await gm.getValue(root);if(raw===undefined)return [];if(raw.schema!==1||!Array.isArray(raw.items))throw Error('收藏正文格式不受支持');return cloneValue(raw.items);};
 const replace=async items=>{await gm.setValue(root,{schema:1,items:cloneValue(items)});if(!sameStorageValue(await read(),items))throw Error('收藏正文写入校验失败');};
 return {all:()=>serial(read),replace:items=>serial(()=>replace(items)),get:key=>serial(async()=>(await read()).find(x=>sameStorageValue(x.key,key))?.data),
  put:(key,data)=>serial(async()=>{const items=(await read()).filter(x=>!sameStorageValue(x.key,key));items.push({key,data});await replace(items);}),
  remove:key=>serial(async()=>replace((await read()).filter(x=>!sameStorageValue(x.key,key)))),
  prune:(scope,live)=>serial(async()=>replace((await read()).filter(x=>x.key[0]!==scope||live.has(x.key[1]+':'+x.key[2]))))};
}

export function userscriptCredentials(gm,prefix='nsf-us-v1:'){
 const key=scope=>prefix+'nodeimage-credential:'+scope;
 return {get:scope=>gm.getValue(key(scope)),put:async(scope,value)=>{
  await gm.setValue(key(scope),value);
  if(!sameStorageValue(await gm.getValue(key(scope)),value))throw Error('NodeImage credential storage unavailable');
 },remove:scope=>gm.deleteValue(key(scope))};
}

export function userscriptJournal(gm,prefix='nsf-us-v1:'){
 const key=k=>prefix+'journal:'+k;
 return {get:k=>gm.getValue(key(k)),set:(k,v)=>gm.setValue(key(k),v),remove:k=>gm.deleteValue(key(k)),prune:async now=>{
  for(const k of await gm.listValues())if(k.startsWith(prefix+'journal:')&&k!==key('active')){const v=await gm.getValue(k);if(v?.expires<now)await gm.deleteValue(k);}
 }};
}
