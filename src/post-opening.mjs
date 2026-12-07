// Scope title and authored-content links; keep native controls and same-post anchors.
export function postOpening(doc,{preview=false}={}){
 const win=doc.defaultView,owned=new Map();let enabled=false;
 const selector='#nsk-body-left .post-list-item .post-title a[href],.flow-hot-ranking .flow-hot-link,.flow-recent-card .flow-recent-link,.flow-recent-dialog .flow-recent-link';
 const contentSelector='.nsk-post .content-item>.post-content,ul.comments li.content-item>.post-content,.flow-discussion-context>.flow-discussion-context-body';
 const postId=url=>/^\/post-([1-9]\d*)-[1-9]\d*\/?$/.exec(url.pathname)?.[1];
 const site=url=>['http:','https:'].includes(url.protocol)&&!url.port&&!url.username&&!url.password&&['nodeseek.com','www.nodeseek.com'].includes(url.hostname);
 function eligible(a){
  if(!a?.matches('a[href]')||a.hasAttribute('download'))return false;
  try{
   const current=new URL(doc.location.href),url=new URL(a.href,doc.location.href);
   if(a.matches(selector)||(/^\/space\/\d+\/?$/.test(current.pathname)&&a.matches('#nsk-frame .discussion-wrapper .discussion-item>a[href]')))return url.origin===current.origin&&!url.username&&!url.password&&!!postId(url);
   const body=a.closest(contentSelector);
   if(!postId(current)||!body||!site(current)||!site(url))return false;
   if(a.closest('pre,code,.md-editor,.comment-menu,[role="button"]')||a.querySelector('img,video,audio')||a.hasAttribute('data-flow-owned')||/^\/api(?:\/|$)/.test(url.pathname))return false;
   if((a.getAttribute('href')||'').trim().startsWith('#')||(url.hash&&postId(url)===postId(current)))return false;
   return true;
  }catch{return false;}
 }
 function restore(a){const saved=owned.get(a);if(!saved)return;for(const name of ['target','rel'])if(a.getAttribute(name)===saved.applied[name])saved.before[name]===null?a.removeAttribute(name):a.setAttribute(name,saved.before[name]);owned.delete(a);}
 function prepare(event){
  const a=event.target?.closest?.('a[href]');if(!a)return;
  if(!eligible(a)){restore(a);return;}
  if(!owned.has(a))owned.set(a,{before:{target:a.getAttribute('target'),rel:a.getAttribute('rel')},applied:{}});
  const saved=owned.get(a),rel=[...new Set((a.getAttribute('rel')||'').split(/\s+/).filter(Boolean).concat('noopener'))].join(' ');
  a.setAttribute('target','_blank');a.setAttribute('rel',rel);saved.applied={target:'_blank',rel};
 }
 const events=['pointerdown','click','auxclick','contextmenu','focusin'];
 function sync(mode){
  const next=mode==='new'&&(win===win.top||preview);if(next===enabled)return;
  enabled=next;for(const type of events)doc[enabled?'addEventListener':'removeEventListener'](type,prepare,true);
  if(!enabled)for(const a of owned.keys())restore(a);
 }
 return {sync,reset:()=>sync('current')};
}
