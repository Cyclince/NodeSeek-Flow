import {rememberUserTagSource,forgetUserTagSource} from './user-tag-sources-context.mjs';
import {levelUserId,userJoinedAt,messagePeerId} from './appearance-user-levels.mjs';
import {nativeBlockList} from './appearance-native-block.mjs';
import {userTagsAccount} from './appearance-user-tags.mjs';

export function profileRoles(value){
  if(!Array.isArray(value)||value.length>32)return [];
  const seen=new Set(),roles=[];
  for(const role of value){
    if(!role||typeof role.name!=='string'||!/^([a-z][a-z0-9-]{0,63})$/.test(role.name)||typeof role.display_text!=='string')continue;
    const text=role.display_text.trim();
    if(!text||text.length>80||seen.has(role.name))continue;
    seen.add(role.name);roles.push({name:role.name,display_text:text});
  }
  return roles;
}

export function profileDetail(value,id){
  const d=value?.detail;if(value?.success!==true||!d||String(d.member_id)!==id||!Number.isSafeInteger(d.member_id)||typeof d.member_name!=='string'||!d.member_name.trim()||d.member_name.length>100)return null;
  const out={member_id:d.member_id,member_name:d.member_name,bio:typeof d.bio==='string'?d.bio.slice(0,4000):'',created_at_str:typeof d.created_at_str==='string'?d.created_at_str.slice(0,80):'',created_at:userJoinedAt(d.created_at),followed:d.followed===true};
  for(const k of ['coin','stardust','nPost','nComment','fans','follows'])if(Number.isFinite(d[k]))out[k]=d[k];
  if(Number.isInteger(d.rank)&&d.rank>=0&&d.rank<=6)out.rank=d.rank;
  out.roles=profileRoles(d.roles);
  return out;
}
export function profileTitles(value){
  if(value?.success!==true||!Array.isArray(value.discussions)||value.discussions.length>100)throw Error('Invalid discussions');
  const seen=new Set(),out=[];
  for(const p of value.discussions){if(!Number.isSafeInteger(p?.post_id)||p.post_id<1||typeof p.title!=='string'||!p.title.trim()||p.title.length>1000||seen.has(p.post_id))continue;seen.add(p.post_id);out.push({id:p.post_id,title:p.title});if(out.length===3)break;}
  return out;
}
export function profileCardBridge(doc){
  let serial=0;const pending=new Map(),win=doc.defaultView;
  const receive=e=>{try{const r=JSON.parse(e.detail),p=pending.get(r.id);if(p){pending.delete(r.id);win.clearTimeout(p.timer);p.resolve(r.ok===true);}}catch{}};
  doc.addEventListener('flow-profile-native-result',receive);
  return {call(op,user){if(op==='hide'){doc.dispatchEvent(new win.CustomEvent('flow-profile-native-command',{detail:JSON.stringify({id:'pc-'+(++serial),path:win.location.pathname,op})}));return Promise.resolve(true);}return new Promise(resolve=>{const id='pc-'+(++serial),timer=win.setTimeout(()=>{pending.delete(id);resolve(false);},1200);pending.set(id,{resolve,timer});doc.dispatchEvent(new win.CustomEvent('flow-profile-native-command',{detail:JSON.stringify({id,path:win.location.pathname,op,user})}));});},destroy(){for(const p of pending.values()){win.clearTimeout(p.timer);p.resolve(false);}pending.clear();doc.removeEventListener('flow-profile-native-result',receive);}};
}

export function appearanceProfileCard(doc,{fetcher,blocks:providedBlocks,bridge=profileCardBridge(doc),afterChange=()=>{},acceptLevel=()=>{},now=Date.now,requestDelay=180,leaveDelay=180,gap=350,timeout=10000}={}){
  const win=doc.defaultView,fetchData=fetcher||win.fetch?.bind(win),fine=win.matchMedia?.('(hover:hover) and (pointer:fine)'),cache=new Map(),marked=new Map();
  let enabled=false,scope='',route='',blocked=false,epoch=0,detailTimer=0,leaveTimer=0,requestTimer=0,lastStart=-Infinity,controller=null,anchor=null,card=null,faceCopy=null,recent=null,focused=false,inside=false,pending=null,startDetails=null,observer=null,resizeObserver=null;
  let placement = null, edgePath = null, crossingEdge = false;
  let roles=[],roleGroup=null;
  const account=()=>userTagsAccount(doc)||'guest';
  const blocks=providedBlocks||nativeBlockList(win,{account,fetcher:fetchData,now,timeout});let blockUI=null,blockButton=null,blockFeedback=null;
  const node=(tag,cls,text)=>{const el=doc.createElement(tag);el.className=cls;if(text!==undefined)el.textContent=text;return el;};
  const userId = a => a && levelUserId(a.href,win.location.href);
  const profileHref = a => '/space/'+userId(a);
  const sourceFace = a => a?.querySelector('img.avatar-normal:not([hidden]),img.avatar:not([hidden]),.flow-pm-avatar>span:not([hidden]),.flow-pm-peer-avatar>span:not([hidden])') || (a?.matches('.flow-pm-peer-avatar') ? a.querySelector('span:not([hidden])') : null);
  const avatar=(t,keyboard=false)=>{
    const a=t?.closest?.('a[href]');
    if(!a || a.closest('.hover-user-card,.flow-profile-pending,.flow-message-dialog-background,.flow-pm-hidden,.flow-pm-filtered'))return null;
    if(a.closest('.post-list-item,.content-item') && a.querySelector('img.avatar-normal'))return levelUserId(a.href,win.location.href)?a:null;
    if(!/^\/notification\/?$/.test(win.location.pathname) || !a.closest('.nsk-notification') || userId(a)==='5230')return null;
    return a.matches('.message-item>a,.flow-pm-peer-avatar') && userId(a) && sourceFace(a) ? a : null;
  };
  let cardHome=null;
  function mountSurface(surface,native=false){
    const modal=anchor?.closest('.flow-message-dialog[open]');
    if(!modal)return;
    if(native){cardHome=doc.createComment('Flow native profile position');surface.before(cardHome);}
    modal.append(surface);
    ownAttr(surface,'popover','manual');ownAttr(surface,'data-flow-profile-floating','');
    surface.showPopover?.();
  }
  const ownAttr=(el,k,v)=>{let attrs=marked.get(el);if(!attrs){attrs=new Map();marked.set(el,attrs);}if(!attrs.has(k))attrs.set(k,el.getAttribute(k));if(el.getAttribute(k)!==v)el.setAttribute(k,v);};
  function restore(){forgetUserTagSource(card);if(cardHome){card?.hidePopover?.();if(cardHome.parentNode && card)cardHome.replaceWith(card);cardHome.remove();cardHome=null;}roleGroup?.remove();roleGroup=null;roles=[];faceCopy?.remove();faceCopy=null;recent?.remove();recent=null;blockButton?.remove();blockFeedback?.remove();blockButton=blockFeedback=blockUI=null;card?.style.removeProperty('--flow-profile-x');card?.style.removeProperty('--flow-profile-y');card?.style.removeProperty('--flow-profile-height');for(const [el,attrs]of marked)for(const [k,v]of attrs)v===null?el.removeAttribute(k):el.setAttribute(k,v);marked.clear();card=null;}
  function close(returnFocus=false){epoch++;win.clearTimeout(detailTimer);win.clearTimeout(leaveTimer);win.clearTimeout(requestTimer);detailTimer=leaveTimer=requestTimer=0;placement=null;edgePath=null;crossingEdge=false;controller?.abort();controller=null;observer?.disconnect();resizeObserver?.disconnect();void bridge.call('hide');const old=anchor;restore();anchor=null;pending?.remove();pending=null;startDetails=null;inside=false;const keyboard=focused;focused=false;afterChange();if(returnFocus&&keyboard&&old?.isConnected)old.focus({preventScroll:true});}
  function scheduleClose(){win.clearTimeout(detailTimer);detailTimer=0;win.clearTimeout(leaveTimer);leaveTimer=win.setTimeout(()=>{leaveTimer=0;if(!inside&&!editingTags()&&!(focused&&(card||pending)?.contains(doc.activeElement)))close();},leaveDelay);}
  const inHoverArea = target => !!target?.nodeType && (anchor?.contains(target) || (card || pending)?.contains(target));
  function place() {
    const surface = card || pending;
    if (!surface || !anchor?.isConnected) return;
    const inset = 12;
    const image = sourceFace(anchor);
    const face = surface.querySelector('.user-head > a');
    if (!image || !face) return;
    const source = image.getBoundingClientRect();
    const box = surface.getBoundingClientRect();
    const photo = face.getBoundingClientRect();
    const originX = source.left + source.width / 2 - (photo.left - box.left + photo.width / 2);
    const originY = source.top + source.height / 2 - (photo.top - box.top + photo.height / 2 + surface.scrollTop);
    const left = Math.max(inset, Math.min(originX, win.innerWidth - box.width - inset));
    const above = source.top - inset, below = win.innerHeight - source.bottom - inset;
    const fromAvatar = win.innerHeight - originY - inset;
    if (!placement) {
      // Choose once for the loading shell and the native card that replaces it.
      const expected = pending ? 400 : box.height;
      if (focused && win.innerWidth <= 600) placement = 'sheet';
      else if (left === originX && originY >= inset && (fromAvatar >= expected || fromAvatar >= above)) placement = 'avatar';
      else placement = below >= expected || below >= above ? 'below' : 'above';
    }
    let top = originY, maxHeight = fromAvatar;
    edgePath = null;
    if (placement === 'sheet') {
      maxHeight = win.innerHeight - 2 * inset;
      top = win.innerHeight - inset - Math.min(box.height, maxHeight);
    } else if (placement !== 'avatar') {
      const down = placement === 'below';
      maxHeight = down ? below : above;
      top = down ? source.bottom : source.top - Math.min(box.height, maxHeight);
      edgePath = {source, left, right:left + box.width, down};
    }
    const coords = {'--flow-profile-x':placement === 'sheet' ? inset : left, '--flow-profile-y':top, '--flow-profile-height':Math.max(0,maxHeight)};
    for (const [key,value] of Object.entries(coords)) {
      const px = value + 'px';
      if (surface.style.getPropertyValue(key) !== px) surface.style.setProperty(key,px);
    }
  }

  function onEdgePath(x,y) {
    if (!edgePath) return false;
    const {source,left,right,down} = edgePath;
    if (!source.height || y < source.top || y > source.bottom) return false;
    const t = (down ? y - source.top : source.bottom - y) / source.height;
    return x >= source.left + (left - source.left) * t && x <= source.right + (right - source.right) * t;
  }

  const blockCurrent=s=>enabled&&blockUI===s&&s.token===epoch&&s.owner===account();
  function blockMessage(text,refresh=false){if(!card)return;if(!blockFeedback){blockFeedback=node('p','flow-profile-block-feedback');blockFeedback.dataset.flowOwned='';blockFeedback.setAttribute('role','status');card.querySelector('.usercard-button-group')?.after(blockFeedback);}blockFeedback.replaceChildren(doc.createTextNode(text));if(refresh){const b=node('button','','刷新页面应用');b.type='button';b.addEventListener('click',()=>win.location.reload());blockFeedback.append(' ',b);}place();}
  function paintBlock(){const s=blockUI,group=card?.querySelector('.usercard-button-group');if(!s||!group||s.id===s.owner)return;
    if(!blockButton?.isConnected){blockButton=node('button','flow-profile-block');blockButton.type='button';blockButton.dataset.flowOwned='';blockButton.dataset.flowProfileAction='block';blockButton.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();void actBlock();});group.append(blockButton);}
    const busy=s.phase==='loading'||s.phase==='saving',disabled=busy||s.owner==='guest',label=s.owner==='guest'?'登录后屏蔽':s.phase==='loading'?'获取中':s.phase==='saving'?(s.value?'取消中…':'屏蔽中…'):s.phase==='error'?'重新读取':s.value?'取消屏蔽':'屏蔽';
    const signature=[s.phase,s.value,s.owner,label].join('|');if(blockButton.dataset.flowBlockRender===signature)return;
    blockButton.dataset.flowBlockRender=signature;blockButton.dataset.blocked=typeof s.value==='boolean'?String(s.value):'unknown';blockButton.dataset.phase=s.phase;blockButton.setAttribute('aria-busy',String(busy));blockButton.setAttribute('aria-disabled',String(disabled));blockButton.disabled=s.owner==='guest';blockButton.replaceChildren();
    if(busy||!s.value||s.phase==='error'){const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('aria-hidden','true');if(busy)svg.classList.add('flow-profile-block-spinner');const path=doc.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',busy?'M20.5 12a8.5 8.5 0 1 1-8.5-8.5':'M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0M6 6l12 12');svg.append(path);blockButton.append(svg);}
    blockButton.append(doc.createTextNode(label));place();
  }
  async function loadBlock(s,force=false){if(!blockCurrent(s)||s.owner==='guest'||s.owner===s.id)return;s.phase='loading';paintBlock();try{const value=await blocks.read(s.id,{force});if(!blockCurrent(s))return;s.value=value;s.phase='ready';blockFeedback?.remove();blockFeedback=null;}catch(e){if(!blockCurrent(s))return;if(blocks.isStopped?.())blocked=true;s.value=null;s.phase='error';blockMessage(e.message||'暂时无法读取屏蔽名单');}paintBlock();}
  async function actBlock(){const s=blockUI;if(!s||!blockCurrent(s)||blocked||s.owner==='guest'||['loading','saving'].includes(s.phase))return;if(s.phase==='error'){await loadBlock(s,true);return;}
    s.phase='saving';paintBlock();try{const result=await blocks.change(s.id,!s.value);if(!blockCurrent(s))return;s.value=result.blocked;s.phase='ready';blockMessage(result.blocked?'已加入原站屏蔽名单。':'已取消原站屏蔽。',true);}catch(e){if(!blockCurrent(s))return;if(blocks.isStopped?.())blocked=true;if(e.uncertain){s.value=null;s.phase='error';}else s.phase='ready';blockMessage(e.message||'操作未完成，请稍后重试');}paintBlock();
  }
  function paintRoles(){
    const menu=card?.querySelector('.user-head .menu');
    if(!menu||!roles.length)return;
    if(!roleGroup){
      roleGroup=node('span','flow-profile-roles');roleGroup.dataset.flowOwned='';
      for(const role of roles){
        const badge=node('span','nsk-badge role-tag role-'+role.name);
        badge.append(node('span','',role.display_text));roleGroup.append(badge);
      }
    }
    const bio=menu.querySelector(':scope>div');
    if(roleGroup.parentNode!==menu||roleGroup.nextElementSibling!==bio)menu.insertBefore(roleGroup,bio);
  }
  function adapt(){if(!card)return;
    const current=card.querySelector('.Username');if(levelUserId(current?.href,win.location.href)!==userId(anchor)||card.style.display==='none'){close();return;}
    const stats=[...card.querySelectorAll('.stat-block>div')],types=[['主题帖','topics',0],['评论数','comments',1],['鸡腿','coin',2],['星辰','stars',3],['粉丝','fans',4]];
    for(const row of stats){const text=row.textContent.trim().replace(/\s+/g,' ');if(/^等级\s+Lv\s*[0-6]$/.test(text)){ownAttr(row,'data-flow-profile-level-row','');continue;}
      for(const [label,key,index]of types){const m=text.match(new RegExp('^'+label+'\\s+(-?[\\d,.]+)$'));if(!m)continue;const textNode=[...row.querySelectorAll('span')].find(el=>el.textContent.trim()===text);if(!textNode)continue;ownAttr(row,'data-flow-profile-stat',key);ownAttr(row,'data-flow-profile-order',String(index));ownAttr(textNode,'data-flow-profile-value',m[1]);ownAttr(textNode,'data-flow-profile-label',label==='评论数'?'评论':label);ownAttr(textNode,'aria-hidden','true');const link=row.querySelector('a');if(link)ownAttr(link,'aria-label',label+' '+m[1]);else{ownAttr(row,'role','group');ownAttr(row,'aria-label',label+' '+m[1]);}}
    }
    for(const a of card.querySelectorAll('.usercard-button-group>a')){const text=a.textContent.trim();const action=text==='关注'||text==='取关'?'follow':text==='私信'?'message':text==='转账'?'transfer':null;if(action){ownAttr(a,'data-flow-profile-action',action);if(action==='follow'){ownAttr(a,'data-flow-profile-followed',String(text==='取关'));ownAttr(a,'aria-label',text==='取关'?'已关注，点击取消关注':'关注');}}}
    const closeButton=card.querySelector('.closeBtn');if(closeButton){ownAttr(closeButton,'role','button');ownAttr(closeButton,'tabindex','0');ownAttr(closeButton,'aria-label','关闭个人资料');}
    paintRoles();paintBlock();place();afterChange();
  }
  function showTitles(titles,error=false){if(!recent)return;const content=recent.querySelector('.flow-profile-titles');content.replaceChildren();if(error||!titles.length){content.append(node('p','flow-profile-empty',error?'暂时无法加载':'暂无发帖'));}else for(const p of titles){const a=node('a','flow-profile-title',p.title);a.href='/post-'+p.id+'-1';content.append(a);}content.removeAttribute('aria-busy');place();}
  async function read(path,signal){
    const delay=Math.max(0,gap-(now()-lastStart));if(delay)await new Promise((resolve,reject)=>{const cancel=()=>{win.clearTimeout(requestTimer);reject(new win.DOMException('Aborted','AbortError'));};signal.addEventListener('abort',cancel,{once:true});requestTimer=win.setTimeout(()=>{signal.removeEventListener('abort',cancel);resolve();},delay);});
    if(signal.aborted||blocked)throw Error('Stopped');lastStart=now();
    const response=await fetchData(new URL(path,win.location.href).href,{method:'GET',credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',headers:{Accept:'application/json'},signal});
    if(signal.aborted)throw new win.DOMException('Aborted','AbortError');
    if([401,403,429].includes(response.status)){blocked=true;throw Error('Unavailable');}
    if(!response.ok||!/\bapplication\/json\b/i.test(response.headers.get('content-type')||'')||Number(response.headers.get('content-length'))>65536)throw Error('Invalid response');
    let text='';if(response.body?.getReader){const reader=response.body.getReader(),decoder=new TextDecoder();let bytes=0;for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;if(bytes>65536){await reader.cancel();throw Error('Too large');}text+=decoder.decode(part.value,{stream:true});}text+=decoder.decode();}else{text=await response.text();if(text.length>65536)throw Error('Too large');}return JSON.parse(text);
  }
  const save=(id,value)=>{cache.delete(id);cache.set(id,value);while(cache.size>100)cache.delete(cache.keys().next().value);};
  function showPending(a, id, keyboard) {
    const row = a.closest('.post-list-item,.content-item');
    const nameLink = [...(row?.querySelectorAll('.info-author a,.author-info a,a.author-name') || [])]
      .find(link => levelUserId(link.href, win.location.href) === id && link.textContent.trim());
    const peer=messagePeerId(win.location.href,win.location.href);
    const nativeName=id===peer ? a.closest('.nsk-notification')?.querySelector('.app-switch>.app-title b') : id===account() ? doc.querySelector('#nsk-right-panel-container .user-card .Username') : null;
    const name=nameLink?.textContent.trim() || [...(nativeName?.childNodes || [])].filter(n=>!n.hasAttribute?.('data-flow-owned')).map(n=>n.textContent).join('').trim() || ('UID '+id);
    const panel = node('section', 'flow-profile-pending');
    panel.dataset.flowProfileCard = '';
    panel.dataset.flowOwned = '';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', name + ' 的个人资料');
    const head = node('div', 'user-head');
    const face = node('a', '');
    face.href = profileHref(a);
    const photo = sourceFace(a);
    const img = node('img', 'avatar-normal');
    img.alt = name;
    if (photo?.currentSrc || photo?.src) img.src = photo.currentSrc || photo.src;
    face.append(img);
    const identity = node('div', 'menu');
    const link = node('a', 'Username', name);
    link.href = profileHref(a);
    identity.append(link);
    head.append(face, identity);
    const status = node('p', 'flow-profile-pending-status', '正在加载资料…');
    status.setAttribute('role', 'status');
    const dismiss = node('button', 'closeBtn', '×');
    dismiss.type = 'button';
    dismiss.setAttribute('aria-label', '关闭个人资料');
    panel.append(head, status, dismiss);
    pending = panel;
    doc.body.append(panel);
    mountSurface(panel);
    place();
    if (keyboard) link.focus({preventScroll:true});
    afterChange();
    return status;
  }

  function queueDetails(immediate = false) {
    if (!startDetails) return;
    win.clearTimeout(detailTimer);
    const run = startDetails;
    const start = () => {
      startDetails = null;
      void run();
    };
    if (immediate) start();
    else detailTimer = win.setTimeout(start, requestDelay);
  }

  function open(a, keyboard = false) {
    close();
    if (!enabled || !a.isConnected) return;
    anchor = a;
    ownAttr(a, 'data-flow-profile-anchor', '');
    focused = keyboard;
    inside = !keyboard;
    const token = epoch, id = userId(a), owner = scope;
    const valid = () => enabled && epoch === token && scope === owner && account() === owner
      && a.isConnected && userId(a) === id && (!a.closest('.flow-message-dialog') || a.closest('.flow-message-dialog').open);
    const status = showPending(a, id, keyboard);
    if (blocked || !fetchData) {
      status.textContent = '暂时无法加载资料';
      return;
    }
    const cached = cache.get(id);
    startDetails = () => loadDetails(id, owner, token, valid, status);
    queueDetails(keyboard || (cached?.detail && now() - cached.detailAt < 60000));
  }

  async function loadDetails(id, owner, token, valid, status) {
    if (!await bridge.call('ready') || !valid()) {
      if (valid()) status.textContent = '暂时无法加载资料';
      return;
    }
    const ctl=new win.AbortController();controller=ctl;const deadline=win.setTimeout(()=>ctl.abort(),timeout);let value=cache.get(id)||{};
    try{
      if (!value.detail || now() < value.detailAt || now() - value.detailAt >= 60000) {
        const detail = profileDetail(await read('/api/account/getInfo/'+id,ctl.signal),id);
        if (!detail) throw Error('Invalid user');
        if (!valid()) return;
        value = {...value, detail, detailAt:now()};
        save(id,value);
      }
      const detail = value.detail;
      acceptLevel(id,detail,value.detailAt);
      if (!await bridge.call('show', detail)) throw Error('Native card unavailable');
      if (!valid()) return;
      const nativeCard = doc.querySelector('.hover-user-card');
      if (!nativeCard || levelUserId(nativeCard.querySelector('.Username')?.href, win.location.href) !== id) throw Error('Native card changed');
      const pendingFocus = pending?.contains(doc.activeElement) ? doc.activeElement : null;
      card = nativeCard;
      rememberUserTagSource(card,anchor);
      roles=detail.roles;
      const seenPhoto = pending?.querySelector('img'), nativeFace = card.querySelector('.user-head>a');
      if (seenPhoto?.complete && seenPhoto.naturalWidth && nativeFace?.querySelector('img')) {
        // Keep the already painted avatar; the original link and Vue image stay intact.
        faceCopy = seenPhoto;
        faceCopy.classList.add('flow-profile-face-copy');
        faceCopy.alt = '';
        faceCopy.setAttribute('aria-hidden','true');
        nativeFace.append(faceCopy);
        if(!nativeFace.getAttribute('aria-label'))ownAttr(nativeFace,'aria-label',detail.member_name+' 的个人主页');
      }
      pending?.remove();
      pending = null;
      ownAttr(card,'data-flow-profile-card','');ownAttr(card,'role','dialog');ownAttr(card,'aria-label',detail.member_name+' 的个人资料');ownAttr(card,'aria-modal','false');
      mountSurface(card,true);
      recent=node('section','flow-profile-recent');recent.dataset.flowOwned='';
      const head=node('div','flow-profile-recent-head'),all=node('a','flow-profile-all','查看全部');
      all.href='/space/'+id+'#/discussions';all.setAttribute('aria-label','查看 '+detail.member_name+' 的全部帖子');
      head.append(node('h3','','最近发帖'),all);
      const titles=node('div','flow-profile-titles');titles.setAttribute('aria-busy','true');
      titles.append(node('p','flow-profile-empty','正在加载…'));recent.append(head,titles);card.append(recent);
      blockUI={id,owner,token,value:null,phase:owner==='guest'?'guest':'loading'};adapt();observer=new win.MutationObserver(records=>{if(records.some(r=>!(r.target.nodeType===1?r.target:r.target.parentElement)?.closest('.flow-user-level,.flow-profile-recent,.flow-profile-block,.flow-profile-block-feedback')))adapt();});observer.observe(card,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['style','href']});if(win.ResizeObserver){resizeObserver=new win.ResizeObserver(place);resizeObserver.observe(card);}
      if (pendingFocus) {
        const selector = pendingFocus.classList.contains('closeBtn') ? '.closeBtn' : '.Username';
        (pendingFocus.isConnected ? pendingFocus : card.querySelector(selector))?.focus({preventScroll:true});
      }
      if(value.titles&&now()-value.titlesAt<300000)showTitles(value.titles);else{const titles=profileTitles(await read('/api/content/list-discussions?uid='+id+'&page=1',ctl.signal));if(valid()){value={...value,titles,titlesAt:now()};save(id,value);showTitles(titles);}}
    }catch{if(valid()){if(card)showTitles([],true);else status.textContent='暂时无法加载资料';}}
    finally{win.clearTimeout(deadline);if(controller===ctl)controller=null;if(valid()&&card&&blockUI){if(blocked){blockUI.phase='error';paintBlock();blockMessage('原站暂时无法访问，请刷新页面后重试');}else void loadBlock(blockUI);}}
  }
  const editingTags=()=>(card||pending)?.hasAttribute('data-flow-tag-editing');
  function over(e) {
    if (!enabled || e.pointerType === 'touch' || !fine?.matches) return;
    if (inHoverArea(e.target)) { crossingEdge=false; win.clearTimeout(leaveTimer); }
    const surface = card || pending;
    if (surface?.contains(e.target)) {
      inside = true;
      // Covering the trigger retargets the pointer without user movement.
      // Keep the original dwell time, including when a quick pass hits the shell.
      if (!detailTimer && !surface.contains(e.relatedTarget)) queueDetails();
      return;
    }
    const a = avatar(e.target);
    if (!a || avatar(e.relatedTarget)===a) return;
    if (anchor === a && surface) {
      inside = true;
      queueDetails();
    } else if(!editingTags())open(a);
  }
  function move(e) {
    if (!crossingEdge || inHoverArea(e.target) || onEdgePath(e.clientX,e.clientY)) return;
    crossingEdge=false;
    inside=false;
    if (!editingTags()) scheduleClose();
  }
  function out(e) {
    if (!enabled) return;
    if (crossingEdge && !e.relatedTarget) {
      crossingEdge=false;
      inside=false;
      if (!editingTags()) scheduleClose();
      return;
    }
    if (!inHoverArea(e.target) || inHoverArea(e.relatedTarget)) return;
    if (e.relatedTarget && anchor?.contains(e.target) && onEdgePath(e.clientX,e.clientY)) {
      crossingEdge=true;
      return;
    }
    inside = false;
    if (!editingTags() && !(focused && (card || pending)?.contains(doc.activeElement))) scheduleClose();
  }
  function click(e){if(!enabled)return;const a=avatar(e.target),cardAvatar=e.target.closest?.('.hover-user-card[data-flow-profile-card] .user-head>a');if(a||cardAvatar){e.stopImmediatePropagation();close();return;}if((card||pending)?.contains(e.target)){if(e.target.closest('[data-flow-profile-action="follow"]'))cache.delete(userId(anchor));if(e.target.closest('.closeBtn'))close(true);return;}if(!editingTags())close();}
  function key(e){if(!enabled)return;const a=avatar(e.target,true);if(a&&e.key==='ArrowDown'){e.preventDefault();void open(a,true);}else if(e.key==='Escape'&&(card||anchor)){if(editingTags()&&e.target.closest?.('[data-flow-user-tags]'))return;e.preventDefault();e.stopPropagation();close(true);}else if(card?.contains(e.target)&&e.target.closest('.closeBtn')&&['Enter',' '].includes(e.key)){e.preventDefault();close(true);}}
  function focus(e) {
    if ((card || pending)?.contains(e.target)) {
      win.clearTimeout(leaveTimer);
      queueDetails(true);
    } else if ((card || pending) && !inside && !editingTags()) close();
  }
  function scroll(e){if((card||pending)?.contains(e.target))return;if(anchor&&!editingTags())close();}
  const events=[['pointerover',over],['pointerout',out],['pointermove',move],['click',click,true],['keydown',key,true],['focusin',focus],['scroll',scroll,true]];for(const [name,fn,capture]of events)doc.addEventListener(name,fn,capture);
  const resize=()=>{placement=null;place();},hidden=()=>{if(doc.hidden)close();};win.addEventListener('resize',resize);doc.addEventListener('visibilitychange',hidden);const hash=()=>{if(anchor?.closest('.nsk-notification'))close();};win.addEventListener('hashchange',hash);
  function reset(){enabled=false;close();cache.clear();route='';}
  function sync(on=true){blocks.sync?.();if(!on){reset();return;}const next=account(),path=win.location.pathname+(/^\/notification\/?$/.test(win.location.pathname)?win.location.hash:'');if(anchor&&!anchor.isConnected)close();if(scope!==next||route!==path){close();cache.clear();if(scope!==next)blocked=false;scope=next;route=path;}enabled=true;}
  return {sync,reset,close:()=>close(),destroy(){reset();blocks.destroy?.();bridge.destroy?.();for(const [name,fn,capture]of events)doc.removeEventListener(name,fn,capture);win.removeEventListener('resize',resize);win.removeEventListener('hashchange',hash);doc.removeEventListener('visibilitychange',hidden);}};
}
