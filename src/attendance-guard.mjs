// Serialize only explicit attendance attempts across Flow tabs. Session-only leases,
// not a daily signed cache; the original site's GET remains authoritative.
export function attendanceScope(sender,extensionId,uid){
  try{const u=new URL(sender.url);return sender.id===extensionId&&sender.frameId===0&&Number.isInteger(sender.tab?.id)&&/^https:\/\/(www\.)?nodeseek\.com$/.test(u.origin)&&/^[1-9]\d*$/.test(String(uid))?`${u.origin}/${uid}`:null;}catch{return null;}
}
export function attendanceGuard(storage,{now=Date.now,token=()=>crypto.randomUUID()}={}){
  const key='flowAttendanceLeasesV1';let queue=Promise.resolve();
  return (scope,owner,message)=>{
    const job=queue.then(async()=>{
      const saved=(await storage.get(key))[key]||{},leases={};
      for(const [k,v]of Object.entries(saved))if(v.until>now())leases[k]=v;
      if(message.type==='attendance:acquire'){
        if(leases[scope]){
          const waiting=Array.isArray(leases[scope].waiting)?leases[scope].waiting:[];
          if(owner!==leases[scope].owner&&!waiting.some(w=>w.tabId===owner&&w.documentId===message.documentId)){
            leases[scope].waiting=[...waiting,{tabId:owner,documentId:message.documentId}];await storage.set({[key]:leases});
          }
          return {busy:true};
        }
        const id=token();leases[scope]={token:id,owner,until:now()+60000};await storage.set({[key]:leases});return {token:id};
      }
      if(leases[scope]?.owner===owner&&leases[scope]?.token===message.token){
        // An uncertain submission stays locked for the full lease. Never replay it.
        const notify=message.resolved?leases[scope].waiting||[]:[];
        if(message.resolved)delete leases[scope];await storage.set({[key]:leases});return {notify};
      }
      return {};
    });queue=job.catch(()=>{});return job;
  };
}


// Keep clock samples session-only: restarting Chrome must obtain a new time base.
export function attendanceDayCache(storage){
  const key='flowAttendanceDaysV1';let pending=Promise.resolve();
  return (scope,message)=>{
    const task=pending.then(async()=>{
      const raw=(await storage.get(key))?.[key],days=new Map(Array.isArray(raw)?raw.slice(-16).filter(e=>Array.isArray(e)&&e.length===2&&typeof e[0]==='string'):[]);
      if(message.type==='attendance:cached')return days.get(scope)??null;
      const s=message.sample,prev=days.get(scope);
      days.delete(scope);
      if(s && ['signed','unsigned'].includes(s.status) && (s.gain===null||Number.isSafeInteger(s.gain)&&s.gain>=0) &&
         [s.server,s.at,s.wallAt,s.rtt].every(Number.isFinite)){
        const {status,gain,server,at,wallAt,rtt}=s;
        // Delayed negative observations cannot replace a confirmed sign-in on the same server day.
        const day=t=>Math.floor((t+28800000)/86400000);
        if(prev?.status==='signed' && status==='unsigned' && day(prev.server)===day(server))
          days.set(scope,{status:'signed',gain:prev.gain,server,at,wallAt,rtt});
        else if(!prev||!Number.isFinite(prev.server)||server>=prev.server)days.set(scope,{status,gain,server,at,wallAt,rtt});
        else days.set(scope,prev);
      }
      await storage.set({[key]:[...days].slice(-16)});return {};
    });pending=task.catch(()=>{});return task;
  };
}
