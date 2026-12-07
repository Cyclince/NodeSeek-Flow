// The account index stays small in chrome.storage; original media never enters that index.
export function bookmarkSnapshotDB(factory){
  let opening;
  function db(){return opening??=new Promise((ok,fail)=>{const q=factory.open('flowCommentSnapshotsV1',1);
    q.onupgradeneeded=()=>q.result.createObjectStore('bodies');q.onerror=()=>{opening=null;fail(q.error);};
    q.onsuccess=()=>{const value=q.result;value.onversionchange=()=>{value.close();opening=null;};ok(value);};
  });}
  async function tx(mode,op){const d=await db();return new Promise((ok,fail)=>{const t=d.transaction('bodies',mode),q=op(t.objectStore('bodies'));
    t.oncomplete=()=>ok(q?.result);t.onabort=()=>fail(t.error||Error('未能保存评论附件'));});}
  return {
    put:(key,v)=>tx('readwrite',s=>s.put(v,key)),get:key=>tx('readonly',s=>s.get(key)),remove:key=>tx('readwrite',s=>s.delete(key)),
    all:async()=>{const d=await db();return new Promise((ok,fail)=>{const t=d.transaction('bodies','readonly'),items=[],q=t.objectStore('bodies').openCursor();q.onsuccess=()=>{const c=q.result;if(c){items.push({key:c.key,data:c.value});c.continue();}};t.oncomplete=()=>ok(items);t.onabort=()=>fail(t.error);});},
    replace:items=>tx('readwrite',s=>{s.clear();for(const item of items)s.put(item.data,item.key);}),
    prune:(scope,live)=>tx('readwrite',s=>{const r=s.openKeyCursor(IDBKeyRange.bound([scope],[scope,[]]));r.onsuccess=()=>{const c=r.result;if(c){if(!live.has(c.key[1]+':'+c.key[2]))s.delete(c.key);c.continue();}};})
  };
}
