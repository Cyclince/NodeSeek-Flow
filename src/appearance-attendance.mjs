export function attendanceRecord(data,uid){
  if(!data||!Object.hasOwn(data,'record'))throw Error('invalid_record');
  if(data.record===null)return {status:'unsigned',gain:null};
  const r=data.record;
  if(!r||typeof r!=='object'||!Number.isSafeInteger(r.gain)||r.gain<0||(r.member_id!=null&&String(r.member_id)!==uid))throw Error('invalid_record');
  return {status:'signed',gain:r.gain};
}
export function attendanceBridge(win){
  return (action,payload={})=>new Promise((resolve,reject)=>{
    const id=win.crypto.randomUUID(),channel='NodeSeekFlow:attendance:v1';
    const done=(error,data)=>{win.clearTimeout(timer);win.removeEventListener('message',receive);error?reject(error):resolve(data);};
    const receive=e=>{if(e.source===win&&e.origin===win.location.origin&&e.data?.channel===channel&&e.data.direction==='response'&&e.data.id===id)done(null,e.data.data);};
    const timer=win.setTimeout(()=>done(Error('native_unavailable')),2000);
    win.addEventListener('message',receive);win.postMessage({channel,direction:'request',id,action,...payload},win.location.origin);
  });
}
// Use monotonic timestamps across documents.
// Use server time for the business date.
export function attendanceLifetime(sample,tick,wall){
  if(!sample||!['signed','unsigned'].includes(sample.status) ||
     (sample.gain!==null&&(!Number.isSafeInteger(sample.gain)||sample.gain<0))||
     (sample.status==='unsigned'&&sample.gain!==null))return 0;
  const {server,at,wallAt,rtt}=sample,day=86400000;
  if(![server,at,wallAt,rtt,tick,wall].every(Number.isFinite)||server<946684800000||server>8640000000000000||at<=0||wallAt<=0||rtt<0||rtt>12000)return 0;
  const elapsed=tick-at,position=(server+28800000)%day;
  if(elapsed<0||Math.abs(wall-wallAt-elapsed)>2000||position<rtt)return 0;
  // Date is rounded to seconds and may have been generated before delivery.
  return Math.max(0,Math.min(day-position-1000-rtt,sample.status==='unsigned'?60000:day)-elapsed);
}
export function appearanceAttendance(doc,{topLevel=true,bridge=attendanceBridge(doc.defaultView),request=doc.defaultView.fetch?.bind(doc.defaultView),send=message=>chrome.runtime.sendMessage(message),afterBalance=()=>{},tick=()=>doc.defaultView.performance.timeOrigin+doc.defaultView.performance.now(),wall=Date.now}={}){
  const win=doc.defaultView;let row=null,card=null,uid=null,route='',generation=0,active=false,busy=false,refreshing=false,dayTimer=0,edgeRetry=0,sample=null,controller=null,animationCleanup=()=>{};
  let state={status:'checking',gain:null},receiptCleanup=()=>{};
  let automatic='off',automaticRevision=0,autoStopped=false,autoRetryAt=0,pendingCompletion=false;
  const integer=n=>Number.isSafeInteger(n)&&n>=0;
  const nativeUid=()=>{const href=doc.querySelector('#nsk-right-panel-container>.user-card .Username')?.getAttribute('href');return /^\/space\/([1-9]\d*)\/?$/.exec(href||'')?.[1]||null;};
  const live=g=>active&&g===generation&&uid===nativeUid()&&route===doc.location.pathname;
  const element=(tag,cls,text)=>{const n=doc.createElement(tag);n.className=cls;if(text!=null)n.textContent=text;return n;};
  function showReceipt(gain){
    receiptCleanup();if(!integer(gain)||!doc.body)return;
    const anchor=element('div','flow-attendance-receipt-anchor'),notice=element('div','flow-attendance-receipt');
    // The existing account-row live region announces the same result once.
    anchor.dataset.flowOwned='';anchor.setAttribute('aria-hidden','true');
    const mark=element('span','flow-attendance-receipt-mark'),svg=doc.createElementNS('http://www.w3.org/2000/svg','svg'),path=doc.createElementNS('http://www.w3.org/2000/svg','path');
    svg.setAttribute('viewBox','0 0 20 20');path.setAttribute('d','m4.5 10 3.5 3.5 7.5-8');svg.append(path);mark.append(svg);
    const copy=element('span','flow-attendance-receipt-copy'),detail=element('span','','获得 ');
    detail.append(element('b','',gain),doc.createTextNode(' 个鸡腿'));copy.append(element('strong','','签到成功'),detail);notice.append(mark,copy);anchor.append(notice);
    const position=()=>anchor.style.setProperty('--flow-attendance-header-bottom',Math.max(0,doc.querySelector('#nsk-head')?.getBoundingClientRect().bottom||0)+'px');
    position();doc.body.append(anchor);win.addEventListener('scroll',position,{passive:true});win.addEventListener('resize',position);
    let removal=0;
    const clear=()=>{win.clearTimeout(timer);win.clearTimeout(removal);win.removeEventListener('scroll',position);win.removeEventListener('resize',position);anchor.remove();if(receiptCleanup===clear)receiptCleanup=()=>{};};
    notice.addEventListener('animationend',event=>{if(event.animationName==='flow-attendance-receipt-out')clear();});
    const timer=win.setTimeout(()=>{
      if(win.matchMedia?.('(prefers-reduced-motion: reduce)').matches){clear();return;}
      notice.classList.add('is-leaving');removal=win.setTimeout(clear,240);
    },2000);
    receiptCleanup=clear;
  }
  function render(){
    if(!row)return;row.setAttribute('aria-busy',String(busy||refreshing));
    const signature=[state.status,state.gain,['unsigned','loading'].includes(state.status)&&(busy||refreshing)].join(':');
    if(row.dataset.signature===signature)return;
    row.dataset.signature=signature;row.replaceChildren();row.dataset.state=state.status;
    const label=element('span','flow-attendance-state',({unsigned:'未签到',signed:'今日已签到',checking:'确认中',loading:'签到中',unknown:'待确认'})[state.status]);
    if(state.status==='signed'){
      const check=element('span','flow-attendance-check');check.setAttribute('aria-hidden','true');
      const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg'),path=doc.createElementNS('http://www.w3.org/2000/svg','path');
      svg.setAttribute('viewBox','0 0 20 20');path.setAttribute('d','m4.5 10 3.5 3.5 7.5-8');svg.append(path);check.append(svg);label.prepend(check);
    }
    row.append(label);
    if(state.status==='signed'){
      if(integer(state.gain)){const gain=element('span','flow-attendance-gain','+');gain.append(element('strong','flow-attendance-number',state.gain),element('span','', ' 鸡腿'));row.append(gain);}return;
    }
    const actions=element('span','flow-attendance-actions');
    const button=(text,cls,fn,disabled=false)=>{const b=element('button',cls,text);b.type='button';b.disabled=disabled;b.addEventListener('click',fn);actions.append(b);};
    if(state.status==='unsigned'||state.status==='loading'){
      button('鸡腿 x 5','flow-attendance-fixed',()=>submit(false),busy||refreshing);
      button('试试手气','flow-attendance-lucky',()=>submit(true),busy||refreshing);
    }else if(state.status==='unknown'){
      button('重新确认','flow-attendance-recheck',()=>refresh(true));const link=element('a','flow-attendance-native','签到页');link.href='/board';actions.append(link);
    }
    row.append(actions);
  }
  async function json(path,method='GET'){
    const c=new win.AbortController();controller=c;const timer=win.setTimeout(()=>c.abort(),12000);
    const start=tick(),startWall=wall();
    try{const r=await request(path,{method,credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',signal:c.signal});if(!r.ok){if([401,403,429].includes(r.status))autoStopped=true;throw Error('http_'+r.status);}const at=tick(),wallAt=wall(),rtt=at-start;
      const date=r.headers?.get('Date'),server=date?Date.parse(date):NaN;
      const clock=Number.isFinite(server)&&new Date(server).toUTCString()===date&&!(Number(r.headers?.get('Age'))>0)&&Math.abs(wallAt-startWall-rtt)<=2000?{server,at,wallAt,rtt}:null;
      return {body:await r.json(),clock};}
    finally{win.clearTimeout(timer);if(controller===c)controller=null;}
  }
  async function account(g){const a=await bridge('snapshot');if(!live(g)||!a||a.uid!==uid)throw Error('account_changed');return a;}
  async function cacheMessage(type,extra={}){
    try{const reply=await send({type:'attendance:'+type,uid,...extra});return reply?.ok?reply.data:null;}catch{return null;}
  }
  function setTimer(){
    win.clearTimeout(dayTimer);dayTimer=0;
    if(!active||doc.hidden)return;
    if(edgeRetry){dayTimer=win.setTimeout(()=>{edgeRetry=0;void refresh(true);},Math.max(1,edgeRetry-tick()));return;}
    if(autoRetryAt>tick()&&automatic!=='off'&&!autoStopped){dayTimer=win.setTimeout(()=>{autoRetryAt=0;void refresh(true);},autoRetryAt-tick());return;}
    if(!sample||(sample.status!=='signed'&&automatic==='off'))return;
    // Recheck status at the next server midnight.

    const remaining=attendanceLifetime({...sample,status:'signed'},tick(),wall());
    // One wakeup just beyond the latest possible midnight, only for a visible tab.
    if(remaining>0)dayTimer=win.setTimeout(()=>{if(!doc.hidden)void refresh();},remaining+1000+sample.rtt+1);
  }
  async function record(g,result,clock){
    if(!live(g))throw Error('account_changed');
    const observed=clock?{...result,...clock}:null;
    sample=attendanceLifetime(observed,tick(),wall())>0?observed:null;
    edgeRetry=0;
    if(!sample && clock && clock.rtt>=0 && clock.rtt<=12000){
      const position=(clock.server+28800000)%86400000,left=86400000-position;
      if(position<clock.rtt || left<=clock.rtt+1000)edgeRetry=clock.at+(position<clock.rtt?1000:left)+clock.rtt+1;
    }
    await cacheMessage('remember',{sample});
    if(!live(g))throw Error('account_changed');
    return result;
  }
  async function read(g){
    await account(g);const {body,clock}=await json('/api/attendance/board?page=1');
    await account(g);return record(g,attendanceRecord(body,uid),clock);
  }
  async function refresh(force=false,updateBalance=false){
    if(!active||busy||refreshing||doc.hidden)return;
    refreshing=true;render();const g=generation;win.clearTimeout(dayTimer);
    const resolve=async()=>{
      const [,saved]=await Promise.all([account(g),force?null:cacheMessage('cached')]);
      if(!live(g))throw Error('account_changed');
      if(attendanceLifetime(saved,tick(),wall())>0){sample=saved;edgeRetry=0;return {status:saved.status,gain:saved.gain};}
      state={status:'checking',gain:null};render();return read(g);
    };
    try{
      let result,entered=false;
      if(win.navigator.locks?.request){
        try{
          const nativeRealm=typeof exportFunction==='function'&&typeof cloneInto==='function';let failed=false,failure;
          const run=()=>{
            entered=true;
            const pending=resolve().then(value=>{result=value;},error=>{failed=true;failure=error;});
            // Keep lock completion in the native realm; retain account data locally.

            return nativeRealm?cloneInto({then:done=>{void pending.then(()=>done());}},win,{cloneFunctions:true}):pending;
          };
          await win.navigator.locks.request('flow-attendance:'+uid,nativeRealm?exportFunction(run,win):run);
          if(failed)throw failure;
        }
        catch(e){if(entered||!live(g))throw e;result=await resolve();}
      }else result=await resolve();
      if(live(g)){state=result;if(updateBalance&&result.status==='signed')try{await balance(g,null,result.gain,false);}catch{}}
    }catch{if(live(g)){sample=null;edgeRetry=0;state={status:'unknown',gain:null};}}
    finally{if(live(g)){refreshing=false;render();setTimer();flushCompletion();maybeAutomatic();}}
  }
  function automaticClock(){
    if(!sample||attendanceLifetime(sample,tick(),wall())<=0)return null;
    return sample.server+Math.max(0,tick()-sample.at);
  }
  function maybeAutomatic(){
    if(!active||automatic==='off'||autoStopped||doc.hidden||busy||refreshing||autoRetryAt>tick()||state.status!=='unsigned'||automaticClock()===null)return;
    void submit(automatic==='random',true);
  }
  function setAutomatic(mode){
    const next=['fixed','random'].includes(mode)?mode:'off';if(next===automatic)return;
    automatic=next;automaticRevision++;autoRetryAt=0;
    if(active){setTimer();if(!busy)void refresh();}
  }
  function animateBalance(old,current,gain){
    animationCleanup();if(old===current||win.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
    const value=card?.querySelector('a[href="/credit"] .flow-stat-value');if(!value||!value.animate)return;
    const display=value.parentElement,overlay=element('span','flow-attendance-roll'),before=element('span','',old),after=element('span','',current),bonus=element('span','flow-attendance-bonus',`+${gain}`);
    overlay.setAttribute('aria-hidden','true');bonus.setAttribute('aria-hidden','true');overlay.append(before,after);display.append(overlay,bonus);display.classList.add('flow-attendance-animating');
    const options={duration:800,easing:'cubic-bezier(.22,.61,.36,1)',fill:'forwards'};
    const animations=[before.animate([{transform:'translateY(0)',opacity:1},{transform:'translateY(-110%)',opacity:0}],options),after.animate([{transform:'translateY(110%)',opacity:0},{transform:'translateY(0)',opacity:1}],options),bonus.animate([{opacity:0,transform:'translateY(2px)'},{opacity:1,transform:'translateY(0)',offset:.1},{opacity:1,transform:'translateY(0)',offset:.8},{opacity:0,transform:'translateY(-2px)'}],{duration:1800,fill:'forwards'})];
    const timer=win.setTimeout(()=>animationCleanup(),1800);
    animationCleanup=()=>{win.clearTimeout(timer);animations.forEach(a=>a.cancel());overlay.remove();bonus.remove();display.classList.remove('flow-attendance-animating');animationCleanup=()=>{};};
  }
  async function balance(g,current,gain,animate){
    const before=await account(g);
    if(!integer(current)){const {body:info}=await json(`/api/account/getInfo/${uid}`);if(info?.success!==true||String(info.detail?.member_id)!==uid||!integer(info.detail.coin))return;current=info.detail.coin;}
    if(!live(g)||!integer(before.coin))return;
    const applied=await bridge('balance',{uid,expected:before.coin,current});
    if(!live(g)||!applied?.applied)return;
    // Let the native Vue render, then adapt the real updated source value.
    await new Promise(resolve=>win.requestAnimationFrame(()=>win.requestAnimationFrame(resolve)));
    if(live(g)){afterBalance();if(animate&&integer(gain))animateBalance(before.coin,current,gain);}
  }
  async function submit(random,auto=false){
    if(!active||busy||refreshing||state.status!=='unsigned')return;
    const revision=automaticRevision,mode=random?'random':'fixed';
    const autoValid=()=>!auto||(automatic===mode&&revision===automaticRevision&&!doc.hidden&&!autoStopped);
    if(!autoValid())return;
    busy=true;state={status:'loading',gain:null};render();const g=generation,attemptUid=uid;let lease=null,resolved=false,posted=false,attempt=null,outcome='uncertain';
    try{
      const locked=await send({type:'attendance:acquire',uid:attemptUid});if(!locked?.ok||!locked.data?.token)throw Error('busy');lease=locked.data.token;
      const fresh=await read(g);if(!live(g))return;
      if(fresh.status==='signed'){state=fresh;resolved=true;await balance(g,null,fresh.gain,false);return;}
      await account(g);
      if(!autoValid()){state=fresh;resolved=true;return;}
      const server=automaticClock();
      if(auto&&server===null){state=fresh;resolved=true;return;}
      if(server!==null){
        const receipt=await cacheMessage('attempt-start',{automatic:auto,mode,server});
        if(auto&&!receipt?.allowed){state=fresh;resolved=true;if(receipt?.retryAfter>0)autoRetryAt=tick()+receipt.retryAfter;return;}
        attempt=receipt?.token||null;
      }
      // Settings, route, account and visibility can change during storage I/O.
      await account(g);
      const finalClock=auto?automaticClock():server;
      if(!autoValid()||(auto&&(finalClock===null||Math.floor((finalClock+28800000)/86400000)!==Math.floor((server+28800000)/86400000)))){
        state=fresh;resolved=true;outcome='cancelled';if(autoValid())edgeRetry=tick()+1500;return;
      }
      posted=true;
      const {body:result,clock}=await json('/api/attendance?random='+String(random),'POST');await account(g);
      if(result?.success===true){
        outcome='signed';
        let verified={status:'signed',gain:integer(result.gain)?result.gain:null};
        await record(g,verified,clock);
        try{
          const reread=await read(g);
          if(reread.status==='signed' || (clock && sample && Math.floor((sample.server+28800000)/86400000)>Math.floor((clock.server+28800000)/86400000)))verified=reread;
          else await record(g,verified,clock);
        }catch{/* POST success is authoritative even when the subsequent GET fails. */}
        if(live(g)){state=verified;resolved=true;render();showReceipt(result.gain);await balance(g,result.current,verified.gain,true);}
      }else{
        const verified=await read(g);if(live(g)){state=verified.status==='signed'?verified:{status:'unknown',gain:null};resolved=true;outcome=verified.status==='signed'?'signed':result?.success===false?'failed':'uncertain';if(verified.status==='signed')await balance(g,null,verified.gain,false);}
      }
    }catch{
      if(live(g)){
        state={status:'unknown',gain:null};
        if(posted){try{const verified=await read(g);if(live(g)&&verified.status==='signed'){state=verified;resolved=true;outcome='signed';await balance(g,null,verified.gain,true);}}catch{/* Remain unknown; never automatically POST again. */}}
      }
    }finally{
      if(attempt){
        const receipt=await cacheMessage('attempt-finish',{token:attempt,outcome:!posted?'cancelled':outcome==='signed'?'signed':autoStopped?'blocked':outcome,uid:attemptUid});
        if(live(g)&&receipt?.retryAfter>0)autoRetryAt=tick()+receipt.retryAfter;
      }
      if(lease)void send({type:'attendance:release',uid:attemptUid,token:lease,resolved:resolved||!posted}).catch(()=>{});
      if(live(g)){busy=false;render();setTimer();flushCompletion();}
    }
  }
  function flushCompletion(){if(!pendingCompletion||!active||busy||refreshing||doc.hidden)return;pendingCompletion=false;void refresh(false,true);}
  function completed(id){if(!active||String(id)!==uid)return;pendingCompletion=true;flushCompletion();}
  const foreground=()=>{if(!active)return;if(doc.hidden){win.clearTimeout(dayTimer);return;}if(pendingCompletion)flushCompletion();else void refresh();};
  function reset(){generation++;win.clearTimeout(dayTimer);pendingCompletion=false;sample=null;state={status:'checking',gain:null};edgeRetry=0;autoRetryAt=0;autoStopped=false;active=false;busy=false;refreshing=false;controller?.abort();controller=null;animationCleanup();receiptCleanup();row?.remove();row=null;card=null;uid=null;win.removeEventListener('focus',foreground);doc.removeEventListener('visibilitychange',foreground);}
  function sync(enabled=true){
    const next=doc.querySelector('#nsk-right-panel-container>.user-card'),id=nativeUid();
    if(!enabled||!topLevel||!next||!id){if(active)reset();return;}
    if(active&&next===card&&uid===id&&route===doc.location.pathname)return;
    reset();active=true;uid=id;card=next;route=doc.location.pathname;row=element('div','flow-attendance');row.dataset.flowOwned='';row.setAttribute('role','status');row.setAttribute('aria-live','polite');card.append(row);
    win.addEventListener('focus',foreground);doc.addEventListener('visibilitychange',foreground);render();void refresh();
  }
  return {sync,reset,refresh,setAutomatic,completed};
}
