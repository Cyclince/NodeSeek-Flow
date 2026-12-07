import {SEARCH_RECORDS_KEY,SEARCH_RECORDS_ORIGINS,SEARCH_RECORDS_LIMITS,searchRecordsState,searchNativeRecord,searchRecordIdentity,searchRecordsView,searchRecordsProjection,searchRecordsImport,searchRecordsEqual} from './search-records-core.mjs';
import {settingsPageSender} from './appearance-core.mjs';
export function searchRecordsSender(sender,id){
 if(sender.id!==id||sender.incognito||sender.tab?.incognito)return null;
 try{const u=new URL(sender.url||'');if(u.pathname==='/options.html'&&settingsPageSender(sender,id))return {settings:true};
 if(sender.frameId===0&&Number.isInteger(sender.tab?.id)&&SEARCH_RECORDS_ORIGINS.includes(u.origin))return {origin:u.origin};}catch{}
 return null;
}
export function searchRecordsStore(storage,{uuid=()=>crypto.randomUUID()}={}){
 async function dispatch(op,m,source){
  const raw=await storage.get([SEARCH_RECORDS_KEY,'flowBackupGenerationV1']),s=searchRecordsState(raw[SEARCH_RECORDS_KEY]);
  const origin=source.origin;let changed=false;
  if(op==='import'){
   if(!origin)throw Error('搜索记录导入来源无效');
   changed=searchRecordsImport(s,origin,m.records,m.categories,uuid);
   if(!changed&&JSON.stringify(s.origins[origin].categories)!==JSON.stringify(m.categories)){
    // Validate the new category list without replacing saved history.
    const copy=searchRecordsState();searchRecordsImport(copy,origin,[],m.categories,uuid);s.origins[origin].categories=copy.origins[origin].categories;changed=true;
   }
  }else if(op==='capture'){
   if(!origin||!s.origins[origin]||typeof m.operation!=='string'||!/^[a-z0-9-]{36}$/.test(m.operation))throw Error('搜索记录保存请求无效');
   if(!Object.hasOwn(s.receipts,m.operation)){
    const value=searchNativeRecord(m.value),identity=searchRecordIdentity(value),old=s.records.find(r=>r.origin===origin&&searchRecordIdentity(r.value)===identity);
    if(old)s.records.splice(s.records.indexOf(old),1);
    s.records.unshift(old?{...old,value:{...old.value,...value},revision:s.revision+1}:{id:uuid(),origin,value,pin:0,revision:s.revision+1});
    s.receipts[m.operation]=origin;changed=true;
   }
  }else if(op==='limit'){
   if(!source.settings||!SEARCH_RECORDS_LIMITS.includes(m.limit))throw Error('请选择 10、20、50 或 100 条');
   changed=s.limit!==m.limit;s.limit=m.limit;
  }else if(['edit','pin','delete'].includes(op)){
   const r=s.records.find(r=>r.id===m.id&&(!origin||r.origin===origin));if(!r)throw Error('这条记录已删除，请重新选择');
   if(m.expected!==r.revision)throw Error('这条记录已变化，请重新打开后编辑');
   if(op==='delete')s.records=s.records.filter(v=>v!==r);
   if(op==='pin'){if(typeof m.pinned!=='boolean')throw Error('置顶请求无效');r.pin=m.pinned?s.records.reduce((max,v)=>Math.max(max,v.pin),0)+1:0;r.revision=s.revision+1;}
   if(op==='edit'){
    const v=searchNativeRecord(m.value);if(!v.query.trim())throw Error('请输入关键词');
    if(s.records.some(x=>x!==r&&x.origin===r.origin&&searchRecordIdentity(x.value)===searchRecordIdentity(v)))throw Error('已存在相同的搜索记录');
    r.value={...r.value,query:v.query,scope:v.scope,category:v.category};r.revision=s.revision+1;
   }changed=true;
  }else if(op==='clear'){
   if(!Array.isArray(m.entries)||m.entries.some(e=>!e||typeof e.id!=='string'||!Number.isSafeInteger(e.revision)))throw Error('清空请求无效');
   const selected=new Map(m.entries.map(e=>[e.id,e.revision]));const next=s.records.filter(r=>r.pin||(origin&&r.origin!==origin)||selected.get(r.id)!==r.revision);
   changed=next.length!==s.records.length;s.records=next;
  }else if(op!=='get')throw Error('搜索记录操作无效');
  if(changed){s.revision++;searchRecordsState(s);await storage.set({[SEARCH_RECORDS_KEY]:s});const check=await storage.get(SEARCH_RECORDS_KEY);if(!searchRecordsEqual(check[SEARCH_RECORDS_KEY],s))throw Error('搜索记录保存未确认，请重试');}
  return {...searchRecordsView(s,origin),projection:origin?searchRecordsProjection(s,origin):undefined,backupGeneration:raw.flowBackupGenerationV1||''};
 }
 return {dispatch};
}
