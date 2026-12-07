import {levelUserId,messagePeerId} from './appearance-user-levels.mjs';
import {userTagsAccount} from './appearance-user-tags.mjs';
import {nativeBlockList} from './appearance-native-block.mjs';

// Full profile header only. Existing PM links and tag/ruling controls retain their handlers.
export function appearanceProfileActions(doc,{accountOf=userTagsAccount,fetcher=doc.defaultView.fetch?.bind(doc.defaultView),blocks:providedBlocks,timeout=10000}={}){
 const win=doc.defaultView,account=()=>accountOf(doc),blocks=providedBlocks||nativeBlockList(win,{account,fetcher,timeout});
 let current=null,epoch=0,stopped=false,lastOwner=null;
 const node=(tag,cls,text)=>{const n=doc.createElement(tag);n.className=cls;n.dataset.flowOwned='';if(text!==undefined)n.textContent=text;return n;};
 const valid=s=>current===s&&s.token===epoch&&s.head.isConnected&&doc.documentElement.hasAttribute('data-flow-style')&&levelUserId(win.location.href,win.location.href)===s.uid&&account()===s.owner;
 const feedback=(s,text)=>{if(valid(s))s.feedback.textContent=text;};
 async function request(s,path,body){
  if(!valid(s)||stopped||s.owner==='guest'||!fetcher)throw Error('请刷新页面后重试');
  const ctl=new win.AbortController();s.controllers.add(ctl);const timer=win.setTimeout(()=>ctl.abort(),timeout);
  try{
   const r=await fetcher(new URL(path,win.location.origin).href,{method:body?'POST':'GET',credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',headers:{Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:ctl.signal});
   if(!valid(s)||ctl.signal.aborted)throw Error('账号或页面已变化');
   if([401,403,429].includes(r.status)){stopped=true;throw Error('原站暂时无法访问，请刷新后重试');}
   if(!r.ok||!/application\/json/i.test(r.headers.get('content-type')||''))throw Error('原站响应异常');
   let text='';if(r.body?.getReader){const reader=r.body.getReader(),decoder=new TextDecoder();let bytes=0;try{for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.length;if(bytes>65536)throw Error('原站响应过大');text+=decoder.decode(part.value,{stream:true});}text+=decoder.decode();}finally{void reader.cancel().catch(()=>{});}}else{text=await r.text();if(text.length>65536)throw Error('原站响应过大');}
   if(!valid(s))throw Error('账号或页面已变化');return JSON.parse(text);
  }finally{win.clearTimeout(timer);s.controllers.delete(ctl);}
 }
 async function followState(s){
  const r=await request(s,'/api/account/getInfo/'+s.uid),u=r?.detail;
  if(r?.success!==true||String(u?.member_id)!==s.uid||typeof u?.followed!=='boolean')throw Error('暂时无法确认关注状态');
  return u.followed;
 }
 function paintFollow(s){
  if(!valid(s))return;
  s.follow.disabled=s.followBusy||stopped;
  s.follow.dataset.followed=String(s.followed===true);
  s.follow.dataset.phase=s.followBusy?'loading':s.followed===null?'error':'ready';
  s.follow.setAttribute('aria-label',s.followed===null?'重新读取关注状态':s.followed?'已关注，点击取消关注':'关注');
  s.follow.textContent=s.followed===null&&!s.followBusy?'重试关注':s.followed?'已关注':'关注';
 }
 async function loadFollow(s){
  s.followBusy=true;paintFollow(s);
  try{const value=await followState(s);if(valid(s))s.followed=value;}
  catch(e){feedback(s,e.message);}
  finally{if(valid(s)){s.followBusy=false;paintFollow(s);}}
 }
 async function changeFollow(s){
  if(!valid(s)||s.followBusy||stopped)return;
  if(s.followed===null){await loadFollow(s);return;}
  s.followBusy=true;paintFollow(s);feedback(s,'');let sent=false;
  try{
   // Recheck before every write; never turn an unknown/error state into an unfollow.
   const before=await followState(s);
   if(before!==s.followed){s.followed=before;feedback(s,'关注状态已更新，请再次确认');return;}
   sent=true;
   const r=await request(s,'/api/fans/'+(before?'del':'add'),{followed_member_id:Number(s.uid)});
   if(r?.success!==true){sent=false;throw Error(typeof r?.message==='string'?r.message.slice(0,120):'操作未完成');}
   const after=await followState(s);if(after===before)throw Error('关注状态尚未确认');
   if(valid(s))s.followed=after;
  }catch(e){if(valid(s)){if(sent)s.followed=null;feedback(s,sent?'操作结果尚未确认，请重新读取关注状态':e.message);}}
  finally{if(valid(s)){s.followBusy=false;paintFollow(s);}}
 }
 function paintBlock(s){
  if(!valid(s))return;
  s.block.disabled=s.blockBusy||stopped||blocks.isStopped?.();
  s.block.dataset.blocked=String(s.blocked===true);s.block.dataset.phase=s.blockBusy?'loading':s.blocked===null?'error':'ready';
  s.block.textContent=s.blocked===null&&!s.blockBusy?'重试屏蔽':s.blocked?'取消屏蔽':'屏蔽';
 }
 async function loadBlock(s){
  s.blockBusy=true;paintBlock(s);
  try{const value=await blocks.read(s.uid);if(valid(s))s.blocked=value;}
  catch(e){feedback(s,e.message);}
  finally{if(valid(s)){s.blockBusy=false;paintBlock(s);}}
 }
 async function changeBlock(s){
  if(!valid(s)||s.blockBusy||stopped||blocks.isStopped?.())return;
  if(s.blocked===null){await loadBlock(s);return;}
  s.blockBusy=true;paintBlock(s);feedback(s,'');
  try{const r=await blocks.change(s.uid,!s.blocked);if(valid(s))s.blocked=r.blocked;}
  catch(e){if(valid(s)){if(e.uncertain)s.blocked=null;feedback(s,e.message);}}
  finally{if(valid(s)){s.blockBusy=false;paintBlock(s);}}
 }
 function reset(){
  epoch++;const s=current;current=null;if(!s)return;
  for(const ctl of s.controllers)ctl.abort();
  if(s.marker?.parentNode){s.marker.replaceWith(s.message);s.message.removeAttribute('data-flow-page-message');}
  s.group.remove();s.feedback.remove();s.head.removeAttribute('data-flow-page-actions');
 }
 function sync(enabled=true){
  const owner=account(),uid=levelUserId(win.location.href,win.location.href),head=doc.querySelector('#nsk-frame .head-container:has(h1.username)');
  blocks.sync?.();if(owner!==lastOwner){stopped=false;lastOwner=owner;}
  if(!enabled||!owner||!uid||!head||!doc.documentElement.hasAttribute('data-flow-style')){reset();return;}
  if(current?.head===head&&current.uid===uid&&current.owner===owner)return;
  reset();
  const group=node('div','flow-page-actions'),status=node('p','flow-page-action-status');
  status.setAttribute('role','status');head.dataset.flowPageActions='';head.append(group,status);
  const s={head,uid,owner,group,feedback:status,token:epoch,controllers:new Set(),followed:null,blocked:null,followBusy:true,blockBusy:true};current=s;
  if(owner==='guest'||owner===uid)return;
  const button=(cls,text,fn)=>{const b=node('button',cls,text);b.type='button';b.addEventListener('click',()=>fn(s));return b;};
  s.follow=button('flow-page-follow','关注',changeFollow);
  s.message=[...head.querySelectorAll('a[href]')].find(a=>messagePeerId(a.href,win.location.href)===uid);
  if(s.message){s.marker=doc.createComment('Flow personal message position');s.message.before(s.marker);s.message.dataset.flowPageMessage='';}
  else{s.message=node('a','flow-page-message','私信');s.message.href='/notification#/message?mode=talk&to='+uid;}
  s.block=button('flow-page-block','屏蔽',changeBlock);
  group.append(s.follow,s.message,s.block);paintFollow(s);paintBlock(s);
  // Same existing account endpoints as the hover card; no post/history reads.
  void loadFollow(s);void loadBlock(s);
 }
 return {sync,reset,destroy(){reset();if(!providedBlocks)blocks.destroy();}};
}
