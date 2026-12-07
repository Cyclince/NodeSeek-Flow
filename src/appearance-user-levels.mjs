// same-origin levels, fixed placeholders and bounded persistent cache.
export function userLevel(detail){
  if(!detail||typeof detail!=='object'||Array.isArray(detail))return null;
  if(Number.isInteger(detail.rank)&&detail.rank>=0&&detail.rank<=6)return detail.rank;
  if(typeof detail.coin!=='number'||!Number.isFinite(detail.coin))return null;
  return Math.min(6,Math.floor(Math.sqrt(Math.max(0,detail.coin))/10));
}
export function levelUserId(href,base){
  try{const u=new URL(href,base),b=new URL(base),m=u.pathname.match(/^\/space\/([1-9]\d*)\/?$/);return u.origin===b.origin&&m&&Number.isSafeInteger(Number(m[1]))?String(Number(m[1])):null;}catch{return null;}
}
export function messagePeerId(href, base) {
  try {
    const url = new URL(href, base);
    if (url.origin !== new URL(base).origin || !/^\/notification\/?$/.test(url.pathname) || !url.hash.startsWith('#/message?')) return null;
    const params = new URLSearchParams(url.hash.slice(10));
    const uid = params.get('to');
    return params.get('mode') === 'talk' && /^[1-9]\d{0,15}$/.test(uid || '') && Number.isSafeInteger(Number(uid)) ? uid : null;
  } catch { return null; }
}

// Public registration timestamp only. Never infer dates from IDs or absolute differences.
export function userJoinedAt(value,now=Date.now()){
  let time=null;
  if(typeof value==='number'&&Number.isFinite(value))time=value<100000000000?value*1000:value;
  else if(typeof value==='string'){
    const parts=value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|[+-](\d{2}):(\d{2}))$/);
    if(parts){const [,year,month,day,hour,minute,second,,zoneHour='0',zoneMinute='0']=parts;
      if(+month>=1&&+month<=12&&+day>=1&&+day<=new Date(Date.UTC(+year,+month,0)).getUTCDate()&&+hour<24&&+minute<60&&+second<60&&+zoneHour<=14&&+zoneMinute<60&&(+zoneHour<14||+zoneMinute===0))time=Date.parse(value);
    }
  }
  return Number.isSafeInteger(time)&&time>=946684800000&&time<=now?time:null;
}
export function userJoinedDays(joinedAt,now=Date.now()){
  return Number.isSafeInteger(joinedAt)&&joinedAt>=946684800000&&Number.isSafeInteger(now)&&joinedAt<=now?Math.ceil((now-joinedAt)/86400000):null;
}
export const messageNameSelector = '#nsk-frame .nsk-notification .talk-list>a[href] .talk-item .middle .name,#nsk-frame .nsk-notification .app-switch>.app-title>b';
export function messageNamePeer(anchor) {
  const {location} = anchor.ownerDocument;
  if (!/^\/notification\/?$/.test(location.pathname) || anchor.closest('.flow-message-dialog-background,.flow-pm-hidden')) return null;
  const named = [...anchor.childNodes].some(node => !node.hasAttribute?.('data-flow-owned') && node.textContent.trim());
  if (!named) return null;
  const link = anchor.closest('.talk-list>a[href]');
  const uid = messagePeerId(link ? link.href : location.href, location.href);
  return uid === '5230' ? null : uid;
}

export function userLevels(doc,{fetcher,now=Date.now,gap=200,ttl=86400000,limit=300,timeout=10000,concurrency=4,cacheClient=null,cacheWait=250,notificationAccount=null}={}){
  const win=doc.defaultView,fetchProfile=fetcher||win.fetch?.bind(win);
  const selector='.post-list-item .info-author a[href],.post-list-item a.info-author[href],.nsk-content-meta-info .author-info a[href],.nsk-content-meta-info a.author-name[href],.hover-user-card[data-flow-profile-card] .Username[href]';
  const nodes=new Map(),cache=new Map(),active=new Map(),unsaved=new Map();
  let locations={list:false,post:true,comments:false,profile:true,messages:true},display='level';
  const allowed=anchor=>locations[anchor.closest('.hover-user-card')?'profile':anchor.closest('.post-list-item')?'list':anchor.closest('.comment-container,.comments,.comment-item')?'comments':'post'];
  let enabled=false,observer=null,timer=0,epoch=0,scope='',scopeAccount='guest',blocked=false,lastStart=-Infinity,loadingCache=false,readingCache=false,cacheToken=null,saveTimer=0;
  const parallel=Math.max(1,Math.min(4,concurrency));
  const account=()=>levelUserId(doc.querySelector('.user-card:not(.hover-user-card) .Username[href]')?.getAttribute('href'),win.location.href)||'guest';
  function needsRefresh(entry){
    if(!entry)return true;
    if(entry.retryAt>now())return false;
    const age=now()-entry.time;
    if(entry.level===null)return age<0 || age>=60000;
    return age<0 || age>=ttl || (display==='level-days' && !Object.hasOwn(entry,'joinedAt'));
  }
  const recordId=r=>r.message?messageNamePeer(r.anchor):r.profile?levelUserId(win.location.href,win.location.href):levelUserId(r.anchor.href,win.location.href);
  function paint(record,level,state=level===null?'pending':'ready',joinedAt=null){
    if(!enabled||!record.anchor.isConnected||recordId(record)!==record.id)return;
    if(record.message && level===null && state==='unavailable'){record.badge?.remove();return;}
    if(!record.badge){const badge=doc.createElement('span');badge.className='flow-user-level';badge.dataset.flowOwned='';record.badge=badge;}
    if(record.native){level=record.nativeLevel;state='ready';}
    const badge=record.badge,text=state==='reading-cache'?'':level===null?'Lv·':`Lv${level}`;
    const days=display==='level-days'&&level!==null?userJoinedDays(joinedAt,now()):null;
    const dayText=days===null?'':days===0?'今天加入':`${days}天`;
    if(days!==null){
      if(!badge.querySelector('.flow-user-level-value')){
        const number=doc.createElement('span'),tenure=doc.createElement('span');number.className='flow-user-level-value';tenure.className='flow-user-tenure';badge.replaceChildren(number,tenure);
      }
      if(badge.firstChild.textContent!==text)badge.firstChild.textContent=text;
      if(badge.lastChild.textContent!==dayText)badge.lastChild.textContent=dayText;
      badge.dataset.withTenure='';
    }else{if(badge.textContent!==text)badge.textContent=text;delete badge.dataset.withTenure;}
    if(badge.dataset.state!==state){badge.dataset.state=state;badge.setAttribute('aria-busy',String(state==='pending'));}
    if(level===null)delete badge.dataset.level;else badge.dataset.level=String(level);
    const label=level===null?(state==='pending'?'等级加载中':'暂未获取等级'):`等级 ${level}${days===null?'':days===0?'，今天加入':`，加入 ${days} 天`}`;
    if(badge.getAttribute('aria-label')!==label)badge.setAttribute('aria-label',label);
    badge.removeAttribute('title');
    if(record.message && record.anchor.matches('.name')){const tags=record.anchor.querySelector(':scope>.flow-ut-inline');if(badge.parentElement!==record.anchor || (tags && badge.nextElementSibling!==tags))record.anchor.insertBefore(badge,tags);}
    else if(record.profile){const role=record.anchor.querySelector(':scope>.flow-ut-inline,:scope>.role-tag');if(badge.parentNode!==record.anchor||(role&&badge.nextElementSibling!==role))record.anchor.insertBefore(badge,role);}
    else if(record.anchor.nextElementSibling!==badge)record.anchor.after(badge);
  }
  function paintCached(r){
    const value=cache.get(r.id);
    if(value?.level!=null){paint(r,value.level,'ready',value.joinedAt);return;}
    if(!value && readingCache && !r.cacheChecked){paint(r,null,'reading-cache');return;}
    paint(r,null,blocked || (value && !needsRefresh(value))?'unavailable':'pending');
  }
  const needsLookup=r=>r.refresh||(r.profile&&active.get(r.id)?.refresh)||!r.native||display==='level-days';
  const wanted=id=>[...nodes.values()].some(r=>r.id===id&&r.visible&&r.anchor.isConnected&&needsLookup(r));
  // Starts are spaced independently from response times; never exceed four active jobs.
  function schedule(){if(enabled&&!blocked&&!doc.hidden&&!loadingCache&&active.size<parallel&&!timer)timer=win.setTimeout(()=>{timer=0;pump();},Math.max(0,Math.ceil(gap-(win.performance.now()-lastStart))));}
  function flushCache(){
    win.clearTimeout(saveTimer);saveTimer=0;
    if(!cacheClient||!cacheToken||!unsaved.size)return;
    const entries=[...unsaved.values()],account=scopeAccount,token=cacheToken;unsaved.clear();
    return Promise.resolve().then(()=>cacheClient.put(account,token,entries)).catch(()=>{});
  }
  function remember(id,level,joinedAt,time=now()){
    const previous=cache.get(id);
    if(previous?.time>time)return;
    if(previous && level===null && previous.level!==null){previous.retryAt=time+60000;return;}
    if(previous && previous.time===time && previous.level===level && (joinedAt==null||previous.joinedAt===joinedAt))return;
    if(joinedAt==null && previous?.joinedAt!=null)joinedAt=previous.joinedAt;
    const value={time,level,...(joinedAt===undefined?{}:{joinedAt})};
    cache.delete(id);cache.set(id,value);while(cache.size>limit)cache.delete(cache.keys().next().value);
    if(level!==null&&cacheClient){unsaved.set(id,joinedAt===undefined?[id,level,time]:[id,level,time,joinedAt]);while(unsaved.size>limit)unsaved.delete(unsaved.keys().next().value);if(cacheToken&&!saveTimer)saveTimer=win.setTimeout(flushCache,200);}
  }
  function mergeEntry(e){
    if(!Array.isArray(e)||![3,4].includes(e.length)||typeof e[0]!=='string'||!/^\d+$/.test(e[0])||!Number.isSafeInteger(Number(e[0]))||Number(e[0])<1||!Number.isInteger(e[1])||e[1]<0||e[1]>6||!Number.isSafeInteger(e[2])||e[2]<0||e[2]>now())return false;
    if(e.length===4 && e[3]!==null && userJoinedDays(e[3],now())===null)return false;
    const local=cache.get(e[0]);
    if(local && local.level!==null && local.time>=e[2]){
      if(local.joinedAt==null && e[3]!=null)local.joinedAt=e[3];
      else return false;
    }else cache.set(e[0],{level:e[1],time:e[2],...(local?.level===null && local.time>=e[2]?{retryAt:local.time+60000}:{}),...(e.length===4||local?.joinedAt!=null?{joinedAt:e[3]??local?.joinedAt??null}:{})});
    while(cache.size>limit)cache.delete(cache.keys().next().value);
    return true;
  }
  function cacheChanged(raw){
    const partition=raw?.scopes?.find(item=>item.scope===scope && item.token===cacheToken);
    if(!enabled||!Array.isArray(partition?.entries))return;
    const changed=new Set();
    for(const entry of partition.entries)if(mergeEntry(entry))changed.add(entry[0]);
    for(const r of nodes.values())if(changed.has(r.id))paintCached(r);
  }
  async function hydrate(token){
    if(!cacheClient)return;
    loadingCache=true;readingCache=true;const account=scopeAccount;
    const deadline=win.setTimeout(()=>{if(token===epoch&&enabled){loadingCache=false;schedule();}},cacheWait);
    try{
      const value=await cacheClient.get(account);
      if(token!==epoch||!enabled)return;
      if(typeof value?.token==='string'&&value.token.length<=80&&Array.isArray(value.entries)&&value.entries.length<=limit){
        cacheToken=value.token;
        for(const e of value.entries)mergeEntry(e);
        flushCache();
      }
    }catch{/* Cache failures must not block same-origin lookups. */}
    finally{
      win.clearTimeout(deadline);
      if(token===epoch){
        readingCache=false;loadingCache=false;
        for(const record of nodes.values())paintCached(record);
        schedule();
      }
    }
  }
  function cancelUnwanted(){for(const job of active.values())if(!wanted(job.id))job.controller.abort();}
  async function readJSON(response,controller){
    if(!/\bapplication\/json\b/i.test(response.headers.get('content-type')||''))throw Error('Non-JSON');
    if(Number(response.headers.get('content-length'))>65536)throw Error('Too large');
    let text='';
    if(response.body?.getReader){const reader=response.body.getReader(),decoder=new TextDecoder();let bytes=0;for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;if(bytes>65536){await reader.cancel();throw Error('Too large');}text+=decoder.decode(part.value,{stream:true});}text+=decoder.decode();}
    else {text=await response.text();if(text.length>65536)throw Error('Too large');}
    return JSON.parse(text);
  }
  async function readUser(job){
    const deadline=win.setTimeout(()=>{job.timedOut=true;job.controller.abort();},timeout);
    try{
      const response=await fetchProfile(new URL(`/api/account/getInfo/${job.id}`,win.location.origin).href,{method:'GET',credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',signal:job.controller.signal,headers:{Accept:'application/json'}});
      if(job.epoch!==epoch||!enabled||blocked||job.controller.signal.aborted)return;
      if([401,403,429].includes(response.status)){
        blocked=true;win.clearTimeout(timer);timer=0;
        for(const other of active.values())if(other!==job)other.controller.abort();
        for(const r of nodes.values())paintCached(r);return;
      }
      if(!response.ok)throw Error('Unavailable');
      const value=await readJSON(response,job.controller);
      if(job.epoch!==epoch||!enabled||blocked||job.controller.signal.aborted)return;
      const detail=value?.success===true?value.detail:null;
      const level=detail&&String(detail.member_id)===job.id?userLevel(detail):null;
      const joinedAt=detail&&String(detail.member_id)===job.id?userJoinedAt(detail.created_at,now()):null;
      const local=cache.get(job.id);
      if(!local || local.time<=job.startedAt)remember(job.id,level,joinedAt);
      for(const r of nodes.values())if(r.id===job.id)paintCached(r);
    }catch{
      if(job.epoch===epoch&&enabled&&!blocked&&wanted(job.id)&&(!job.controller.signal.aborted||job.timedOut)){
        remember(job.id,null,null);for(const r of nodes.values())if(r.id===job.id)paintCached(r);
      }
    }finally{
      win.clearTimeout(deadline);
    }
  }
  async function runJob(job){
    const read=async()=>{
      if(cacheClient?.peek && !job.refresh){
        try{
          const entry=await cacheClient.peek(scopeAccount,job.id);
          if(job.epoch!==epoch||job.controller.signal.aborted)return;
          mergeEntry(entry);
          for(const r of nodes.values())if(r.id===job.id){r.cacheChecked=true;paintCached(r);}
        }catch{/* Direct read still works. */}
        if(job.epoch!==epoch||job.controller.signal.aborted||!needsRefresh(cache.get(job.id)))return;
      }
      await readUser(job);
      if(job.epoch===epoch && cacheClient?.peek)await flushCache();
    };
    try{
      if(cacheClient?.peek && win.navigator.locks?.request){
        let entered=false;
        try{
          const nativeRealm=typeof exportFunction==='function'&&typeof cloneInto==='function';let failed=false,failure;
          const run=()=>{
            entered=true;
            const pending=read().catch(error=>{failed=true;failure=error;});
            // Keep Web Lock completion in the native realm.

            return nativeRealm?cloneInto({then:done=>{void pending.then(()=>done());}},win,{cloneFunctions:true}):pending;
          };
          await win.navigator.locks.request('flow-level:'+scope+'|'+job.id,{signal:job.controller.signal},nativeRealm?exportFunction(run,win):run);
          if(failed)throw failure;
        }
        catch(e){if(entered||job.controller.signal.aborted)throw e;await read();}
      }
      else await read();
    }catch{/* Disposal cancels queued Web Locks. */}
    finally{if(active.get(job.id)===job){active.delete(job.id);schedule();}}
  }
  function pump(){
    if(!enabled||blocked||doc.hidden||loadingCache||active.size>=parallel)return;
    let target;
    for(const r of nodes.values()){
      if(!needsLookup(r)||!r.visible||!r.anchor.isConnected||active.has(r.id))continue;
      paintCached(r);
      if(!r.refresh && !needsRefresh(cache.get(r.id)))continue;
      target=r;break;
    }
    if(!target)return;
    const job={id:target.id,controller:new win.AbortController(),epoch,startedAt:now(),refresh:!!target.refresh};target.refresh=false;active.set(job.id,job);lastStart=win.performance.now();
    void runJob(job);schedule();
  }
  function clear(){
    epoch++;enabled=false;observer?.disconnect();observer=null;
    win.clearTimeout(timer);timer=0;win.clearTimeout(saveTimer);saveTimer=0;unsaved.clear();cacheToken=null;loadingCache=false;readingCache=false;
    for(const job of active.values())job.controller.abort();active.clear();lastStart=-Infinity;
    for(const r of nodes.values())r.badge?.remove();nodes.clear();cache.clear();
  }
  function sync(on=true,nextLocations=locations,nextDisplay=display){
    display=nextDisplay==='level-days'?'level-days':'level';
    locations={list:nextLocations.list===true,post:nextLocations.post!==false,comments:nextLocations.comments===true,profile:nextLocations.profile!==false,messages:nextLocations.messages!==false};
    if(!on){clear();return;}
    if(!fetchProfile||!win.IntersectionObserver)return;
    const nextAccount=notificationAccount && /^\/notification\/?$/.test(win.location.pathname) ? notificationAccount(doc) : account();
    if(!nextAccount){clear();return;}
    const next=win.location.origin+'|'+nextAccount;
    const starting=!enabled||scope!==next;
    if(scope!==next){if(scope&&cacheClient){const previous=scopeAccount;void Promise.resolve().then(()=>cacheClient.clear(previous)).catch(()=>{});}clear();scope=next;scopeAccount=nextAccount;blocked=false;}
    enabled=true;
    if(starting)void hydrate(epoch);
    if(!observer)observer=new win.IntersectionObserver(entries=>{
      for(const entry of entries){const r=nodes.get(entry.target);if(r)r.visible=entry.isIntersecting;}
      cancelUnwanted();
      schedule();
    },{rootMargin:'0px',threshold:0});
    for(const [anchor,r]of nodes){
      if(!anchor.isConnected||(r.profile&&!locations.profile)||(r.message&&!locations.messages)||(!r.message&&!r.profile&&(!anchor.matches(selector)||!allowed(anchor)))||recordId(r)!==r.id){observer.unobserve(anchor);r.badge?.remove();nodes.delete(anchor);}
      else paintCached(r);
    }
    for(const anchor of doc.querySelectorAll(selector)){
      if(nodes.has(anchor)||!allowed(anchor)||anchor.querySelector('img')||anchor.closest('.info-last-commenter,.signature,.post-content,.md-editor'))continue;
      const id=levelUserId(anchor.href,win.location.href);if(!id)continue;
      const r={anchor,id,visible:false,badge:null};nodes.set(anchor,r);paintCached(r);observer.observe(anchor);
    }
    if(locations.messages && /^\/notification\/?$/.test(win.location.pathname)){
      for(const anchor of doc.querySelectorAll(messageNameSelector)){
        if(nodes.has(anchor))continue;
        const id=messageNamePeer(anchor);if(!id)continue;
        const r={anchor,id,message:true,visible:false,badge:null};nodes.set(anchor,r);paintCached(r);observer.observe(anchor);
      }
    }
    const heading=doc.querySelector('.head-container h1.username'),profileId=levelUserId(win.location.href,win.location.href);
    if(heading&&profileId&&locations.profile){
      let r=nodes.get(heading);if(!r){r={anchor:heading,id:profileId,profile:true,visible:false,badge:null};nodes.set(heading,r);observer.observe(heading);}
      const card=[...doc.querySelectorAll('.card-item')].find(e=>e.querySelector('.name')?.textContent.trim()==='等级'&&e.querySelector('use[href="#level"]'));
      const value=card?.querySelector('.value')?.textContent.trim();r.native=!!value&&/^[0-6]$/.test(value);r.nativeLevel=r.native?Number(value):null;
      if(!r.observed && (r.native || heading.textContent.trim())){
        r.observed=true;
        let detail=null;
        const receive=e=>{try{detail=JSON.parse(e.detail);}catch{}};
        heading.addEventListener('flow-public-profile-result',receive);
        heading.dispatchEvent(new win.CustomEvent('flow-public-profile-read',{bubbles:true}));
        heading.removeEventListener('flow-public-profile-result',receive);
        const matched=String(detail?.member_id)===profileId;
        const level=matched?userLevel(detail):r.nativeLevel;
        const joined=matched?userJoinedAt(detail.created_at,now()):null;
        const at=matched && Number.isFinite(detail.observedAt)?Math.min(now(),detail.observedAt):now();
        if(level!==null)remember(profileId,level,joined??undefined,at);
        r.refresh=joined===null;
      }
      paintCached(r);
    }
    cancelUnwanted();
    schedule();
  }
  const visibility=()=>{if(doc.hidden){flushCache();win.clearTimeout(timer);timer=0;for(const job of active.values())job.controller.abort();}else if(enabled)sync();};
  doc.addEventListener('visibilitychange',visibility);
  return {sync,cacheChanged,seed(id,detail,at=now()){if(enabled&&String(detail?.member_id)===id&&userLevel(detail)!==null){remember(id,userLevel(detail),userJoinedAt(detail.created_at,now()),at);for(const r of nodes.values())if(r.id===id)paintCached(r);}},reset:clear,suspend(){flushCache();clear();},destroy(){clear();doc.removeEventListener('visibilitychange',visibility);}};
}

export function levelCacheClient(send){
  const call=async(type,account,extra={})=>{const response=await send({type:'levels:cache:'+type,account,...extra});if(!response?.ok)throw Error('Level cache unavailable');return response.data;};
  return {get:account=>call('get',account),peek:(account,id)=>call('peek',account,{id}),put:(account,token,entries)=>call('put',account,{token,entries}),clear:account=>call('clear',account)};
}
