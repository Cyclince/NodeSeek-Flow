// fixed, same-window bridge. No network, credentials, arbitrary code or form access.
(()=>{
  if(window!==window.top)return;
  const channel='NodeSeekFlow:attendance:v1';
  const valid=n=>Number.isSafeInteger(n)&&n>=0;
  const identity=u=>u&&/^[1-9]\d*$/.test(String(u.member_id))?String(u.member_id):null;
  window.addEventListener('message',event=>{
    const m=event.data;
    if(event.source!==window||event.origin!==location.origin||m?.channel!==channel||m.direction!=='request'||typeof m.id!=='string'||m.id.length>80)return;
    if(!['snapshot','balance'].includes(m.action))return;
    const user=window.__config__?.user,card=window.meCard?.user,uid=identity(user);
    let data=uid?{uid,coin:valid(user.coin)?user.coin:null}:null;
    if(m.action==='balance'){
      data={applied:false};
      if(uid===m.uid&&valid(m.current)&&valid(m.expected)&&[m.expected,m.current].includes(user.coin)&&(!card||identity(card)===uid&&[m.expected,m.current].includes(card.coin))){
        user.coin=m.current;if(card)card.coin=m.current;data={applied:true};
      }
    }
    window.postMessage({channel,direction:'response',id:m.id,data},location.origin);
  });
})();
