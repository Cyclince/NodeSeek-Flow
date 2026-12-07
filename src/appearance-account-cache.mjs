import {ACCOUNT_CARD_LABELS,ACCOUNT_CARD_CACHE_TTL,accountCardRecord} from './account-card-cache.mjs';
import {appearanceParsed} from './appearance-startup.mjs';
import {accountCardView} from './account-card-view.mjs';
let accountCardSequence=0;
// Read account identity from native login configuration.

export function accountCardIdentity(doc){
  const id='account-cache-'+(++accountCardSequence);let account=null;
  const receive=e=>{try{const r=JSON.parse(e.detail);if(r.id===id&&r.ok&&(r.account==='guest'||/^[1-9]\d{0,15}$/.test(r.account)))account=r.account;}catch{}};
  doc.addEventListener('flow-profile-native-result',receive);
  try{doc.dispatchEvent(new doc.defaultView.CustomEvent('flow-profile-native-command',{detail:JSON.stringify({id,op:'account',path:doc.location.pathname})}));}finally{doc.removeEventListener('flow-profile-native-result',receive);}
  return account;
}
export function accountCardCapture(card,uid){
  const name=card?.querySelector('.user-head .Username[href]');
  if(!name||new URL(name.href).pathname.replace(/\/$/,'')!=='/space/'+uid||!appearanceParsed(card))return null;
  const entries=[...card.querySelectorAll('.user-stat .flow-stat-display')];
  const values=ACCOUNT_CARD_LABELS.map(label=>entries.find(n=>n.firstElementChild?.textContent===label)?.querySelector('.flow-stat-value')?.textContent);
  const tools=[...card.querySelectorAll('.user-head .flow-account-tools>:is(a,span,button)')].filter(n=>!n.hidden&&(n.childNodes.length||n.getAttribute('title')!=='切换主题模式')).map(n=>n.getAttribute('title')||n.getAttribute('aria-label')||'工具');
  return accountCardRecord({name:name.textContent,avatar:card.querySelector('.user-head img')?.src||'',values,tools});
}
export function appearanceAccountCache(doc,{topLevel=true,identity=accountCardIdentity,send=m=>chrome.runtime.sendMessage(m),now=Date.now,ready=()=>doc.readyState!=='loading'||!!doc.querySelector('#nsk-frame')?.nextElementSibling}={}){
  const win=doc.defaultView;let active=false,uid=null,generation=0,read=false,cached=null,node=null,timer=0,lastSaved='',savedAt=0;
  const native=()=>doc.querySelector('#nsk-right-panel-container>.user-card:not(.hover-user-card)');
  const live=(g,owner)=>active&&g===generation&&uid===owner&&identity(doc)===owner&&doc.documentElement.hasAttribute('data-flow-style');
  function remove(){node?.remove();node=null;win.clearTimeout(timer);timer=0;}
  function reset(){active=false;uid=null;generation++;read=false;cached=null;lastSaved='';savedAt=0;remove();}
  async function message(type,owner,extra={}){try{const r=await send({type:'account-card:'+type,uid:owner,...extra});return r?.ok?r.data:null;}catch{return null;}}
  function paint(){
    const right=doc.querySelector('#nsk-right-panel-container');
    if(!right||!cached||!live(generation,uid)||now()>=cached.expiresAt||native()&&ready()){remove();return;}
    if(!node){node=accountCardView(doc,cached.card);timer=win.setTimeout(()=>{cached=null;remove();},Math.max(1,cached.expiresAt-now()));}
    if(node.parentElement!==right)right.prepend(node);
  }
  function sync(enabled=true){
    if(!enabled||!topLevel||!doc.documentElement.hasAttribute('data-flow-style')||win.chrome?.extension?.inIncognitoContext){reset();return;}
    active=true;const owner=identity(doc);
    if(owner!==uid){generation++;remove();uid=owner;cached=null;read=false;lastSaved='';savedAt=0;}
    if(!owner){remove();return;}
    const g=generation;
    if(owner==='guest'){if(!read){read=true;void message('get',owner);}remove();return;}
    const card=native(),snapshot=card&&ready()?accountCardCapture(card,owner):null;
    if(snapshot){
      remove();cached=null;const signature=JSON.stringify(snapshot);
      if(signature!==lastSaved||now()-savedAt>ACCOUNT_CARD_CACHE_TTL/2){lastSaved=signature;savedAt=now();void message('remember',owner,{card:snapshot});}
      return;
    }
    // Unknown/mismatched native cards are never masked by a previous account.
    if(card&&ready()){remove();return;}
    if(!read){read=true;void message('get',owner).then(result=>{
      if(!live(g,owner)||native()&&ready())return;
      const record=accountCardRecord(result?.card),expiresAt=result?.expiresAt;
      if(record&&Number.isFinite(expiresAt)&&expiresAt>now()&&expiresAt<=now()+ACCOUNT_CARD_CACHE_TTL){cached={card:record,expiresAt};paint();}
    });}
    paint();
  }
  return {sync,reset};
}
