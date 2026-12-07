import {tagSourceContext} from './user-tag-sources-core.mjs';
const userTagCardSources=new WeakMap();
function tagSourceTitle(node){
 if(!node)return '';
 const copy=node.cloneNode(true);copy.querySelectorAll('[data-flow-owned],.nsk-badge,svg,script,style').forEach(n=>n.remove());
 return copy.textContent.replace(/\s+/g,' ').trim();
}
function tagSourceFromTrigger(doc,trigger,uid,name){
 const origin=doc.location.origin,profile={kind:'card',title:(name||'用户')+' 的个人主页',url:origin+'/space/'+uid};
 const row=trigger?.closest('.post-list-item');
 if(row){const link=row.querySelector('.post-title a[href],a.post-title[href],.title a[href]');if(link)return {kind:'list',title:tagSourceTitle(link),url:link.href};}
 const conversation=trigger?.closest('.nsk-notification');
 if(conversation&&/^\/notification\/?$/.test(doc.location.pathname)){
  const heading=conversation.querySelector('.app-title b'),peer=heading?[...heading.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim():'';
  return {kind:'message',title:peer?'与 '+peer+' 的私信':'当前私信会话',url:doc.location.href};
 }
 const content=trigger?.closest('.content-item,.nsk-post');
 if(content&&/^\/post-[1-9]\d*-[1-9]\d*\/?$/.test(doc.location.pathname)){
  const heading=doc.querySelector('.nsk-post .post-title h1,.nsk-post h1,h1.post-title')||doc.querySelector('.nsk-post-title,.post-title,h1');
  const title=tagSourceTitle(heading?.querySelector('a.post-title-link,a[href^="/post-"]')||heading)||'帖子';
  let preview=false;try{preview=doc.defaultView!==doc.defaultView.top&&!!doc.defaultView.frameElement?.matches('iframe.flow-topic-frame[data-flow-preview-frame]');}catch{}
  const source={kind:preview?'preview':'post',title,url:origin+doc.location.pathname};
  const link=content.querySelector(':scope>.nsk-content-meta-info .floor-link[href]');
  if(content.matches('.nsk-post')||!!content.closest('.nsk-post'))source.floor=0;
  else if(link){try{const u=new URL(link.href),floor=Number(u.hash.slice(1)),post=doc.location.pathname.match(/^\/post-(\d+)-/);if(u.origin===origin&&u.pathname.startsWith('/post-'+post[1]+'-')&&/^#\d+$/.test(u.hash)&&floor>0&&link.textContent.trim()==='#'+floor){source.floor=floor;source.url=u.href;}}catch{}}
  return source;
 }
 return profile;
}
export function rememberUserTagSource(card,trigger){
 const uid=new URL(trigger.href).pathname.match(/^\/space\/(\d+)/)?.[1],doc=trigger.ownerDocument,name=card.querySelector('.Username')?.textContent.trim();
 userTagCardSources.set(card,tagSourceFromTrigger(doc,trigger,uid,name));
}
export function forgetUserTagSource(card){if(card)userTagCardSources.delete(card);}
export function userTagSourceFor(doc,host,person,place){
 const fallback={kind:place==='profile'?'profile':'card',title:person.name+' 的个人主页',url:doc.location.origin+'/space/'+person.uid};
 const value=place==='row'?{kind:'manager'}:place==='profile'?fallback:userTagCardSources.get(host?.closest('[data-flow-profile-card]'))||fallback;
 try{return tagSourceContext(value,doc.location.origin);}catch{return tagSourceContext(fallback,doc.location.origin);}
}
