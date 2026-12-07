export function backupJournalDB(factory){
 let opening;
 const db=()=>opening??=new Promise((resolve,reject)=>{
  const q=factory.open('flowBackupTransactionsV1',1);
  q.onupgradeneeded=()=>q.result.createObjectStore('records');
  q.onerror=()=>{opening=null;reject(q.error);};
  q.onsuccess=()=>{q.result.onversionchange=()=>{q.result.close();opening=null;};resolve(q.result);};
 });
 async function op(mode,fn){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('records',mode),q=fn(t.objectStore('records'));t.oncomplete=()=>resolve(q?.result);t.onabort=()=>reject(t.error||Error('备份暂存失败'));});}
 return {get:key=>op('readonly',s=>s.get(key)),set:(key,v)=>op('readwrite',s=>s.put(v,key)),remove:key=>op('readwrite',s=>s.delete(key)),
  prune:now=>op('readwrite',s=>{const q=s.openCursor();q.onsuccess=()=>{const c=q.result;if(c){if(c.key!=='active'&&c.value?.expires<now)c.delete();c.continue();}};})};
}
