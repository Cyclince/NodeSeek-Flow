import {flowIcon,showFlowScrollLockedDialog} from './appearance-dom.mjs';
import {levelUserId} from './appearance-user-levels.mjs';
import {userTagsAccount} from './appearance-user-tags.mjs';

// Reuse an already rendered profile image, including the site's external avatar CDN.
// Never accept executable/data URLs or embedded credentials; this is not persisted.
export function rulingsAvatar(value,base){if(typeof value!=='string'||!value.trim())return '';try{const u=new URL(value,base);return u.href.length<=2048&&!u.username&&!u.password&&(u.protocol==='https:'||u.protocol==='http:'&&u.origin===new URL(base).origin)?u.href:'';}catch{return '';}}

// one read-only panel; all action text comes from the validated server contract.
export function appearanceRulings(doc,{send=m=>chrome.runtime.sendMessage(m),accountOf=userTagsAccount,closeProfile=()=>{},topLevel=doc.defaultView===doc.defaultView?.top}={}){
 const win=doc.defaultView,entries=new Map(),filters=[['all','全部'],['reward','奖励'],['penalty','处罚'],['other','其他']];
 let enabled=false,account=null,path='',dialog=null,epoch=0,current=null;
 const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className='flow-rul-'+cls;if(text!==undefined)n.textContent=text;return n;};
 const button=(cls,text,fn)=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();fn(b);});return b;};
 const live=s=>enabled&&dialog===s.dialog&&s.dialog.open&&s.owner===account&&accountOf(doc)===account&&doc.documentElement.hasAttribute('data-flow-style');
 function cleanup(s){if(!s)return;win.clearTimeout(s.scrollTimer);win.cancelAnimationFrame?.(s.heightFrame);s.resize?.disconnect();win.removeEventListener('resize',s.onResize);}
 function close(){epoch++;cleanup(current);current=null;if(dialog){const d=dialog;dialog=null;d.close();d.remove();}}
 function removeEntries(){for(const b of entries.keys())b.remove();entries.clear();for(const group of doc.querySelectorAll('[data-flow-rulings-group]'))group.removeAttribute('data-flow-rulings-group');for(const group of doc.querySelectorAll('.flow-rul-profile-tools'))group.remove();}
 function mount(person,group,after){
  let b=[...entries.keys()].find(n=>n.parentNode===group||(person.source&&entries.get(n)?.source===person.source));
  if(b){entries.set(b,person);if(b.parentNode!==group){const old=b.parentElement;group.append(b);group.dataset.flowRulingsGroup='';old?.removeAttribute('data-flow-rulings-group');if(old?.classList.contains('flow-rul-profile-tools'))old.remove();}b.toggleAttribute('data-flow-toolbar-extra',group.classList.contains('flow-ut-profile-tools'));return;}
  b=button('entry','管理记录',trigger=>open(entries.get(trigger),trigger));b.dataset.flowRulings='';b.setAttribute('aria-haspopup','dialog');b.dataset.flowOwned='';b.dataset.flowProfileAction='rulings';
  if(after)after.after(b);else group.append(b);b.toggleAttribute('data-flow-toolbar-extra',group.classList.contains('flow-ut-profile-tools'));group.dataset.flowRulingsGroup='';entries.set(b,person);
 }
 function sync(ready=true){
  const next=accountOf(doc),route=win.location.pathname;
  if(!ready||!topLevel||!doc.documentElement.hasAttribute('data-flow-style')||!next){reset();return;}
  if(next!==account||route!==path){close();removeEntries();}enabled=true;account=next;path=route;
  for(const b of entries.keys())if(!b.isConnected)entries.delete(b);
  for(const card of doc.querySelectorAll('[data-flow-profile-card]:not(.flow-profile-pending)')){
   const a=card.querySelector('.Username[href]'),group=card.querySelector('.usercard-button-group'),uid=levelUserId(a?.href,win.location.href);
   if(uid&&group){const image=card.querySelector('.user-head img');mount({uid,name:a.textContent.trim(),avatar:rulingsAvatar(image?.currentSrc||image?.src,win.location.href),source:card.querySelector('.user-head')},group,group.querySelector('.flow-profile-block'));}
  }
  if(/^\/space\/[1-9]\d*\/?$/.test(route)){
   const head=doc.querySelector('.head-container:has(h1.username)'),name=head?.querySelector('h1.username'),uid=levelUserId(win.location.href,win.location.href);
   if(head&&uid){
    const root=head.closest('.nsk-container')||head;
    const block=[...root.querySelectorAll('button,a')].find(n=>!n.closest('.selector')&&['屏蔽','取消屏蔽'].includes(n.textContent.trim()));
    const tags=head.querySelector(':scope>.flow-ut-profile-tools');
    let group=head.querySelector(':scope>.flow-page-actions')||tags||block?.parentElement||head.querySelector('.usercard-button-group,.flow-rul-profile-tools');
    if(!group){group=el('div','profile-tools');head.append(group);}
    const image=head.querySelector('img');const text=[...name.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim()||String(uid);
    mount({uid,name:text,avatar:rulingsAvatar(image?.currentSrc||image?.src,win.location.href),source:head},group,group.classList.contains('flow-page-actions')?group.querySelector('.flow-page-block'):tags?null:block);
   }
  }
 }
 // Copy visible, inert identity badges only; no actions or data requests.
 function identityContext(source){
  const badges=[];const visible=n=>!n.closest('[hidden]')&&win.getComputedStyle(n).display!=='none'&&win.getComputedStyle(n).visibility!=='hidden';
  const copy=n=>{
   if(n.nodeType===3)return doc.createTextNode(n.textContent);
   if(n.nodeType!==1||!['SPAN','B','STRONG','I','EM','SVG','PATH','RECT','CIRCLE','LINE','POLYLINE','G'].includes(n.tagName.toUpperCase()))return null;
   const svg=n.namespaceURI==='http://www.w3.org/2000/svg',c=svg?doc.createElementNS(n.namespaceURI,n.localName):doc.createElement('span');
   for(const a of n.attributes)if(/^(class|title|aria-label|aria-hidden|data-level|data-state|data-with-tenure|viewBox|fill|stroke|stroke-width|stroke-linecap|stroke-linejoin|d|x|y|width|height|rx|cx|cy|r|x1|x2|y1|y2|points)$/.test(a.name))c.setAttribute(a.name,a.value);
   for(const child of n.childNodes){const item=copy(child);if(item)c.append(item);}return c;
  };
  for(const n of source?.querySelectorAll('.flow-user-level,.nsk-badge,.role-tag,.flow-ut-chip')||[]){
   if(!visible(n)||n.parentElement?.closest('.flow-user-level,.nsk-badge,.role-tag,.flow-ut-chip'))continue;
   const c=copy(n);if(!c)continue;
   if(n.matches('.nsk-badge,.role-tag')){const css=win.getComputedStyle(n);for(const key of ['color','backgroundColor','borderColor','borderStyle','borderWidth'])c.style[key]=css[key];c.classList.add('flow-rul-role');}
   badges.push(c);
  }
  const bio=source?.querySelector('.menu>div:not(.flow-ut-inline),.word>p');
  return {badges,bio:bio&&visible(bio)?bio.textContent.trim():''};
 }
 function link(text,url){const a=el('a','link',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.append(flowIcon(doc,'external'));return a;}
 function record(item){
  const row=el('article','record');row.dataset.recordId=String(item.id);
  if(item.effects.length){const amounts=el('div','amounts');for(const effect of item.effects){const part=el('div','amount '+(effect.value>0?'flow-rul-positive':'flow-rul-negative'));part.append(el('span','number',effect.text),el('span','unit',effect.unit));amounts.append(part);}row.append(amounts);}
  const main=el('div','main');
  if(item.category){const label=el('span','badge',item.category.key==='penalty'?'处罚':item.category.label);label.dataset.category=item.category.key;main.append(label);}
  if(item.actionGroups.length){const groups=el('div','groups');for(const group of item.actionGroups){const line=el('div','group'),actions=el('div','actions');line.append(el('span','scope',group.label));group.actions.forEach((a,i)=>{if(i)actions.append(el('span','separator',' · '));actions.append(el('span','action',a.text));});line.append(actions);groups.append(line);}main.append(groups);}
  if(item.newTitle){const p=el('p','new-title');p.append(el('span','title-label','新标题：'),doc.createTextNode('「'+item.newTitle+'」'));main.append(p);}
  if(item.reason)main.append(el('p','reason',item.reason));
  if(item.fallbackText)main.append(el('p','fallback',item.fallbackText));
  else if(item.displayIncomplete&&!item.actionGroups.some(g=>g.actions.some(a=>a.code==='post.move.unknown')))main.append(el('p','fallback','部分动作请查看原记录。'));
  row.append(main);
  const footer=el('div','footer'),meta=el('div','meta'),time=el('time');time.dateTime=new Date(item.createdAtMs).toISOString();time.textContent=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(item.createdAtMs);
  meta.append(time,el('span','admin','管理员 · '+item.admin.name));const links=el('div','links');if(item.links.post)links.append(link('原帖',item.links.post));links.append(link('记录 #'+item.id,item.links.record));footer.append(meta,links);row.append(footer);return row;
 }
 function status(s,text,retry=false,empty=false){s.status.classList.toggle('flow-rul-empty',empty);s.status.replaceChildren();if(empty){const icon=el('span','empty-icon');icon.setAttribute('aria-hidden','true');const svg=flowIcon(doc,'box');svg.querySelector('path').setAttribute('d','M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h4');icon.append(svg);s.status.append(icon);}s.status.append(el('span',null,text));if(retry)s.status.append(button('retry','重试',()=>{if(Date.now()<(s.retryAt||0))return;void load(s,Boolean(s.next),true);}));s.status.hidden=!text;}
 function fitHeight(s){
  if(!live(s))return;
  if(!s.heightItems?.length){s.list.style.setProperty('--flow-rul-content-height','190px');return;}
  const probe=el('div','height-probe');probe.inert=true;probe.setAttribute('aria-hidden','true');
  const css=win.getComputedStyle(s.list);probe.style.width=Math.max(0,s.list.clientWidth-(parseFloat(css.paddingLeft)||0)-(parseFloat(css.paddingRight)||0))+'px';
  for(const item of s.heightItems)probe.append(record(item));s.list.append(probe);
  const height=Math.ceil(probe.getBoundingClientRect().height)+(parseFloat(css.paddingBottom)||0);probe.remove();
  s.list.style.setProperty('--flow-rul-content-height',Math.max(144,height)+'px');
 }
 function queueHeight(s){if(win.requestAnimationFrame){win.cancelAnimationFrame(s.heightFrame);s.heightFrame=win.requestAnimationFrame(()=>fitHeight(s));}else fitHeight(s);}
 function counts(s,data){s.filters.hidden=data.all===0;for(const [k] of filters){const b=s.filters.querySelector('[data-filter="'+k+'"]');b.querySelector('span').textContent=String(data[k]);b.setAttribute('aria-selected',String(k===s.filter));}}
 function maybeMore(s){if(live(s)&&!s.loading&&!s.failed&&s.next&&s.list.scrollHeight-s.list.scrollTop-s.list.clientHeight<220)void load(s,true);}
 async function load(s,append=false,fresh=false,restarted=false){
  if(!live(s)||s.loading)return;
  const token=++epoch,cursor=append?s.next:null,filter=s.filter;s.loading=true;s.failed=false;s.list.setAttribute('aria-busy','true');status(s,'正在加载…');
  try{
   const reply=await send({type:'rulings:get',account:s.owner,uid:s.person.uid,category:filter,cursor,fresh});
   if(!live(s)||token!==epoch)return;
   if(!reply?.ok)throw Object.assign(Error(reply?.error||'rulings_unavailable'),{retryAt:reply?.retryAt});
   const page=reply.data.page;
   if(append&&s.revision!==page.memberRevision)throw Error('rulings_revision');
   if(append&&page.items.some(item=>s.ids.has(item.id)))throw Error('rulings_data');
   if(!append){s.items.replaceChildren();s.ids.clear();s.list.scrollTop=0;}
   s.revision=page.memberRevision;s.next=page.nextCursor;counts(s,page.counts);
   if(filter==='all'&&!append){s.heightItems=page.items.slice(0,50);queueHeight(s);}
   for(const item of page.items){s.ids.add(item.id);s.items.append(record(item));}
   status(s,s.ids.size?'':page.counts.all===0?'暂无管理记录':'暂无'+filters.find(([k])=>k===filter)[1]+'记录',false,!s.ids.size);s.retryAt=0;
  }catch(error){
   if(!live(s)||token!==epoch)return;
   if(error.message==='rulings_revision'&&!restarted){s.loading=false;s.next=null;s.ids.clear();s.items.replaceChildren();await load(s,false,true,true);return;}
   s.failed=true;s.retryAt=error.retryAt||0;
   const wait=s.retryAt>Date.now();status(s,wait?'请求暂受限制，请于 '+new Intl.DateTimeFormat('zh-CN',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(s.retryAt)+' 后重试。':'管理记录暂时无法加载，请重试。',true);
  }finally{if(live(s)&&token===epoch){s.loading=false;s.list.setAttribute('aria-busy','false');if(!s.failed)win.queueMicrotask(()=>maybeMore(s));}}
 }
 function open(person,trigger){
  if(!enabled||!person)return;const context=identityContext(person.source);close();closeProfile();
  const d=el('dialog','dialog');d.dataset.flowOwned='';d.dataset.flowRulings='';d.setAttribute('aria-label',person.name+'的管理记录');dialog=d;
  const header=el('div','header'),identity=el('div','identity'),avatar=el('span','avatar',person.name.slice(0,1));
  if(person.avatar){const img=el('img');img.src=person.avatar;img.alt='';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>img.remove(),{once:true});avatar.append(img);}
  const titles=el('div','titles'),nameLine=el('div','name-line');nameLine.append(el('h2','name',person.name),...context.badges);titles.append(nameLine);if(context.bio)titles.append(el('p','bio',context.bio));identity.append(avatar,titles);const dismiss=button('close','',close);dismiss.setAttribute('aria-label','关闭管理记录');dismiss.append(flowIcon(doc,'close'));header.append(identity,dismiss);
  const tabs=el('div','tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','管理记录分类');const list=el('div','list');list.tabIndex=0;list.setAttribute('role','tabpanel');list.setAttribute('aria-label','管理记录列表');
  const items=el('div','items'),message=el('div','status');message.setAttribute('role','status');message.setAttribute('aria-live','polite');list.append(items,message);
  const s={dialog:d,person,owner:account,filter:'all',filters:tabs,list,items,status:message,ids:new Set(),next:null,revision:null,loading:false,heightItems:null,scrollTimer:0,heightFrame:0};current=s;
  for(const [key,label] of filters){const b=button('tab',label,()=>{if(s.filter===key)return;epoch++;s.loading=false;s.filter=key;s.next=null;s.revision=null;s.ids.clear();items.replaceChildren();for(const tab of tabs.children)tab.setAttribute('aria-selected',String(tab===b));void load(s);});b.dataset.filter=key;b.setAttribute('role','tab');b.setAttribute('aria-selected',String(key==='all'));b.append(el('span',null,''));tabs.append(b);}
  tabs.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const array=[...tabs.children],at=array.indexOf(doc.activeElement),idx=e.key==='Home'?0:e.key==='End'?3:(at+(e.key==='ArrowRight'?1:3))%4;array[idx].focus();array[idx].click();});
  list.addEventListener('scroll',()=>{list.classList.add('flow-rul-scrolling');win.clearTimeout(s.scrollTimer);s.scrollTimer=win.setTimeout(()=>list.classList.remove('flow-rul-scrolling'),800);maybeMore(s);},{passive:true});d.append(header,tabs,list);doc.body.append(d);
  s.onResize=()=>queueHeight(s);win.addEventListener('resize',s.onResize);if(win.ResizeObserver){let width=0;s.resize=new win.ResizeObserver(()=>{const next=list.clientWidth;if(next!==width){width=next;queueHeight(s);}});s.resize.observe(list);}
  let outside=false;const isOutside=e=>{const r=d.getBoundingClientRect();return e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom);};
  d.addEventListener('pointerdown',e=>outside=isOutside(e));d.addEventListener('pointerup',e=>{if(outside&&isOutside(e))close();outside=false;});d.addEventListener('pointercancel',()=>outside=false);
  d.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation();});
  d.addEventListener('close',()=>{cleanup(s);if(dialog===d){dialog=null;current=null;epoch++;}d.remove();if(trigger?.isConnected)trigger.focus({preventScroll:true});else doc.querySelector('a[href="/space/'+person.uid+'"]')?.focus({preventScroll:true});},{once:true});
  showFlowScrollLockedDialog(d);dismiss.focus({preventScroll:true});void load(s);
 }
 function reset(){enabled=false;account=null;close();removeEntries();}
 return {sync,reset,close,open};
}
