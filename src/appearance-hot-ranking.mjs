import {appearanceParsed} from './appearance-startup.mjs';
import {hotTitleLayout} from './hot-title-layout.mjs';
// compact sidebar. Failed refreshes keep existing rows without a badge.
export function appearanceHotRanking(doc,{send=message=>chrome.runtime.sendMessage(message),topLevel=doc.defaultView===doc.defaultView?.top,now=Date.now,onPreview=null}={}){
 const layout=hotTitleLayout(doc);
 const win=doc.defaultView,periods={realtime:'实时',daily:'日榜',weekly:'周榜'};
 let card=null,panel=null,tabs=[],enabled=false,selected='realtime',snapshot=null,timer=null,pending=false,generation=0,nextRequest=0;
 const node=(tag,cls,text)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
 function stopTimer(){if(timer!==null)win.clearTimeout(timer);timer=null;}
 function render(){
  if(!card)return;
  for(const tab of tabs){const active=tab.dataset.period===selected;tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;}
  panel.setAttribute('aria-labelledby','flow-hot-tab-'+selected);
  const items=snapshot?.boards?.[selected]?.items;
  const signature=selected+':'+(snapshot?.snapshot_id||'empty');
  if(panel.dataset.signature===signature)return;panel.dataset.signature=signature;
  layout.reset();panel.replaceChildren();
  if(!items?.length){const empty=node('p','flow-hot-empty',snapshot?'暂时没有上榜帖子':'热榜数据准备中');panel.append(empty);return;}
  const list=node('ol','flow-hot-list');
  for(const [i,item]of items.entries()){
   const row=node('li','flow-hot-row'),rank=node('span','flow-hot-rank'+(i<3?' flow-hot-leading':''),String(i+1));rank.setAttribute('aria-label','第 '+(i+1)+' 名');
   const link=node('a','flow-hot-link');link.href='/post-'+item.post_id+'-1';link.setAttribute('aria-label',item.title);
   const text=node('span','flow-hot-text');text.append(node('span','flow-hot-copy',item.title));link.append(text);
   const restricted=Number.isInteger(item.read_level)&&item.read_level>0&&item.read_level<=99;
   if(restricted){
    text.setAttribute('data-flow-hot-inline',item.title);text.firstElementChild.setAttribute('data-flow-hot-copy','');link.setAttribute('aria-label',item.title);
    const tail=node('span','flow-hot-tail'),ellipsis=node('span');ellipsis.setAttribute('data-flow-hot-ellipsis','');ellipsis.setAttribute('aria-hidden','true');tail.append(ellipsis);
    const badge=node('span','flow-hot-read-level');badge.setAttribute('aria-hidden','true');
    const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg'),use=doc.createElementNS('http://www.w3.org/2000/svg','use');
    svg.setAttribute('class','iconpark-icon');use.setAttribute('href','#lock');svg.append(use);badge.append(svg,doc.createTextNode(String(item.read_level)));tail.append(badge);text.append(tail);
   }
   const description=[restricted?'阅读需要 Lv'+item.read_level:null,item.category,item.replies+' 回复',item.heat.toLocaleString()+' 热度'].filter(Boolean).join(' · ');
   const detail=node('span','flow-hot-sr',description);detail.id='flow-hot-detail-'+item.post_id;link.setAttribute('aria-describedby',detail.id);
   row.append(rank,link,detail);
   if(typeof onPreview==='function'){const preview=node('button','flow-preview-trigger flow-hot-preview','预览');preview.type='button';preview.setAttribute('aria-haspopup','dialog');preview.setAttribute('aria-label','预览：'+item.title);preview.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();onPreview(link.href,item.title,preview);});row.append(preview);}
   list.append(row);
  }
  panel.append(list);layout.observe(panel);
 }
 function select(key,focus=false){if(!periods[key])return;selected=key;render();if(focus)tabs.find(t=>t.dataset.period===key)?.focus({preventScroll:true});}
 function create(){
  card=node('section','flow-hot-ranking');card.dataset.flowOwned='';card.setAttribute('aria-labelledby','flow-hot-title');
  const header=node('header','flow-hot-heading'),title=node('h2');title.id='flow-hot-title';
  const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg'),shape=doc.createElementNS('http://www.w3.org/2000/svg','path');
  svg.setAttribute('class','flow-hot-title-icon');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
  shape.setAttribute('fill-rule','evenodd');shape.setAttribute('d','M12.8 1.5c1 4.8 7 6.6 7 12.9 0 5.1-3.3 8.1-7.8 8.1s-7.8-3-7.8-7.4c0-3.4 1.8-5.8 4.2-7.8-.4 2.7.6 4 1.9 4.7-.7-4.4 1.7-6.2 2.5-10.5Zm-.5 11.8c.4 2.2 3 3.4 3 5.4 0 1.7-1.5 2.6-3.3 2.6s-3.2-1.1-3.2-2.6c0-1.8 2.3-2.8 3.5-5.4Z');svg.append(shape);title.append(svg,node('span',null,'热榜'));
  const nav=node('div','flow-hot-tabs');nav.setAttribute('role','tablist');nav.setAttribute('aria-label','热榜周期');
  tabs=Object.entries(periods).map(([key,label])=>{const tab=node('button',null,label);tab.type='button';tab.id='flow-hot-tab-'+key;tab.dataset.period=key;tab.setAttribute('role','tab');tab.setAttribute('aria-controls','flow-hot-panel');tab.addEventListener('click',()=>select(key));tab.addEventListener('keydown',e=>{const keys=Object.keys(periods),i=keys.indexOf(selected);if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();select(keys[e.key==='Home'?0:e.key==='End'?2:(i+(e.key==='ArrowRight'?1:2))%3],true);});nav.append(tab);return tab;});
  header.append(title,nav);panel=node('div','flow-hot-panel');panel.id='flow-hot-panel';panel.setAttribute('role','tabpanel');card.append(header,panel);render();
 }
 function schedule(){stopTimer();if(enabled&&topLevel&&doc.visibilityState!=='hidden')timer=win.setTimeout(refresh,Math.max(1000,nextRequest-now(),60000));}
 function accept(result){
  if(!result)return;
  if(result.snapshot&&(!snapshot||result.snapshot.revision>=snapshot.revision))snapshot=result.snapshot;
  nextRequest=Number.isSafeInteger(result.next_request_at_ms)?result.next_request_at_ms:now()+60000;render();
 }
 async function refresh(){
  stopTimer();if(!enabled||pending||!topLevel||doc.visibilityState==='hidden'||!card?.isConnected)return;
  if(now()<nextRequest){schedule();return;}
  pending=true;const token=generation;
  try{
   if(!snapshot){
    // Read the validated shared snapshot without waiting for an in-flight network refresh.
    try{const cached=await send({type:'hot-ranking:cached'});if(!enabled||token!==generation)return;if(cached?.ok)accept(cached.data);}catch{}
    if(!enabled||token!==generation)return;
   }
   if(doc.visibilityState==='hidden')return;
   const response=await send({type:'hot-ranking:get'});if(!enabled||token!==generation)return;
   if(response?.ok)accept(response.data);
   else nextRequest=now()+60000;
  }catch{nextRequest=now()+60000;}
  finally{pending=false;if(enabled)schedule();}
 }
 function reset(){layout.reset();enabled=false;generation++;stopTimer();card?.remove();card=null;panel=null;tabs=[];}
 function sync(active=true){
  if(!active||!topLevel){reset();return;}
  const sidebar=doc.querySelector('#nsk-right-panel-container');if(!sidebar){reset();return;}
  const post=sidebar.querySelector('.new-discussion'),account=sidebar.querySelector('.user-card');
  const guest=sidebar.querySelector('.nsk-panel a[href="/signIn.html"]')?.closest('.nsk-panel');
  let anchor=post||account||guest;while(anchor&&anchor.parentElement!==sidebar)anchor=anchor.parentElement;
  // Do not insert into an open account component or jump ahead of a pending compose entry.
  if(!appearanceParsed(sidebar)&&(!post&&!guest||!appearanceParsed(anchor)))return;
  enabled=true;if(!card)create();
  if(anchor){if(anchor.nextElementSibling!==card)anchor.after(card);}else if(card.parentNode!==sidebar)sidebar.prepend(card);
  layout.refresh();if(!pending&&timer===null)refresh();
 }
 function visibility(){if(doc.visibilityState==='hidden')stopTimer();else if(enabled)refresh();}
 doc.addEventListener('visibilitychange',visibility);
 return {sync,reset,destroy(){reset();layout.destroy();doc.removeEventListener('visibilitychange',visibility);}};
}
