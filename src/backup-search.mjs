export const BACKUP_SEARCH_ORIGINS=['https://www.nodeseek.com','https://nodeseek.com'];
export function backupSearchRecords(records){
 if(!Array.isArray(records)||records.length>100)throw Error('搜索历史格式不受支持');
 return records.map(r=>{
  if(!r||Object.keys(r).some(k=>!['query','scope','category'].includes(k))||typeof r.query!=='string'||!r.query.length||r.query.length>10000||!['post','user','google'].includes(r.scope)||!(r.category===null||typeof r.category==='string'&&r.category.length<=1000))throw Error('搜索历史格式不受支持');
  return {query:r.query,scope:r.scope,category:r.category};
 });
}
export function installBackupSearchBridge(win,api){
 if(win!==win.top||!BACKUP_SEARCH_ORIGINS.includes(win.location.origin)||win.__flowBackupSearchBridge)return;
 win.__flowBackupSearchBridge=true;
 const key='_search_history_v2';
 api.runtime.onMessage.addListener((m,sender,respond)=>{
  if(!m?.type?.startsWith('backup-search:')||sender.id!==api.runtime.id||sender.tab)return;
  try{
   const raw=win.localStorage.getItem(key),records=backupSearchRecords(raw===null?[]:JSON.parse(raw));
   if(m.type==='backup-search:read'){respond({ok:true,origin:win.location.origin,raw,records});return;}
   if(m.type!=='backup-search:write'||m.origin!==win.location.origin)throw Error('搜索历史请求无效');
   if(raw!==m.expected){respond({ok:false,conflict:true,error:'搜索历史已在其他页面变化，请重试'});return;}
   if(m.raw!==null)backupSearchRecords(JSON.parse(m.raw));
   if(m.raw===null)win.localStorage.removeItem(key);else win.localStorage.setItem(key,m.raw);
   if(win.localStorage.getItem(key)!==m.raw)throw Error('搜索历史写入校验失败');
   win.dispatchEvent(new win.Event('flow-search-history-restored'));
   respond({ok:true,origin:win.location.origin});
  }catch{respond({ok:false,error:'无法读写搜索历史，请检查站点存储后重试'});}
 });
}
export function backupSearchAdapter(api){
 async function pages(){
  const tabs=await api.tabs.query({});
  const results=await Promise.all(tabs.filter(t=>Number.isInteger(t.id)&&!t.incognito).map(async tab=>{
   try{const r=await api.tabs.sendMessage(tab.id,{type:'backup-search:read'},{frameId:0});if(r?.ok&&BACKUP_SEARCH_ORIGINS.includes(r.origin))return {...r,tabId:tab.id};}catch{}
  }));
  return results.filter(Boolean);
 }
 async function read(origins,{allowEmpty=false}={}){
  const found=await pages(),out={};
  for(const p of found){backupSearchRecords(p.records);if(out[p.origin]&&out[p.origin].raw!==p.raw)throw Error('搜索历史正在变化，请重试');out[p.origin]=p;}
  for(const origin of origins||[])if(!out[origin])throw Error('请先打开 '+origin+' 页面，再导入备份');
  if(!Object.keys(out).length&&!allowEmpty)throw Error('请先打开 NodeSeek 页面，再导出包含搜索历史的备份');
  return origins?Object.fromEntries(origins.map(o=>[o,out[o]])):out;
 }
 return {read,async write(origin,expected,raw){
  const found=await read([origin]),p=found[origin];
  // A retry after a lost response is idempotent.
  if(p.raw===raw)return {ok:true};
  if(p.raw!==expected)return {ok:false,conflict:true};
  const result=await api.tabs.sendMessage(p.tabId,{type:'backup-search:write',origin,expected,raw},{frameId:0});
  if(!result?.ok&&!result?.conflict)throw Error('搜索历史恢复中断，请重新打开对应站点后重试');
  return result;
 }};
}
