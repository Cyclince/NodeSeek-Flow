// The account card is hydrated by NS; fetched HTML may only contain its config.
export function paginationAccount(doc,url){
 for(const a of doc.querySelectorAll('.user-card a[href]')){try{const u=new URL(a.getAttribute('href'),url),m=u.pathname.match(/^\/space\/(\d+)\/?$/);if(u.origin===new URL(url).origin&&m)return m[1];}catch{}}
 const encoded=doc.querySelector('#temp-script')?.textContent.trim();if(encoded){try{const config=JSON.parse(decodeURIComponent(Array.from(doc.defaultView?.atob?doc.defaultView.atob(encoded):atob(encoded),c=>'%'+c.charCodeAt(0).toString(16).padStart(2,'0')).join('')));if(config.user===null)return '0';if(Number.isSafeInteger(config.user?.member_id)&&config.user.member_id>0)return String(config.user.member_id);return null;}catch{return null;}}
 return '0';
}
export function paginationNext(doc,url){
 const a=doc.querySelector('.nsk-pager a.pager-next:not([aria-disabled="true"])');if(!a)return null;
 try{const u=new URL(a.getAttribute('href'),url),base=new URL(url);if(u.origin!==base.origin||u.href===base.href||u.hash)return null;
  // The site's next link is authoritative; keep the category/search/sort context.
  const family=p=>p.replace(/^\/page(?:\/|-)?\d+\/?$/,'/').replace(/\/\d+\/?$/,'').replace(/\/$/,'');
  if(family(u.pathname)!==family(base.pathname))return null;
  const filters=v=>[...v.searchParams].filter(([k])=>!['page','p'].includes(k)).sort().map(x=>x.join('=')).join('&');
  if(filters(u)!==filters(base))return null;return u.href;
 }catch{return null;}
}
export function appearancePagination(doc,{queue,afterChange=()=>{}}){
 const win=doc.defaultView;let list=null,next=null,path='',marker='',enabled=false,busy=false,failed=false,control=null,controller=null,generation=0;
 const appended=[],seen=new Set(),visited=new Set();
 const account=()=>paginationAccount(doc,win.location.href);
 const key=n=>{const a=n.querySelector('.post-title a[href],a.post-title[href],a[href*="/post-"]');return a?.getAttribute('href')?.match(/\/post-(\d+)-/)?.[1]||null;};
 function status(text,retry=false,detail=''){if(!control)return;control.replaceChildren();control.hidden=!text;if(retry){const b=doc.createElement('button');b.type='button';b.textContent=text;b.onclick=()=>load();control.append(b);if(detail){const error=doc.createElement('span');error.className='flow-page-error-detail';error.textContent=detail;control.append(error);}}else control.textContent=text;}
 async function load(){if(!enabled||busy||!next||visited.has(next)||doc.querySelector('.flow-topic-preview[open]'))return;busy=true;failed=false;const token=generation,url=next;controller=new win.AbortController();status('加载中…');try{
  const html=await queue.read(url,{signal:controller.signal}),parsed=new win.DOMParser().parseFromString(html,'text/html');if(token!==generation||win.location.href!==path||account()!==marker)return;
  const source=parsed.querySelector('ul.post-list:not(.topic-carousel-panel)');if(!source||!parsed.querySelector('#nsk-frame'))throw Error('列表结构不匹配');
  const parsedAccount=paginationAccount(parsed,url);if(parsedAccount===null||parsedAccount!==marker)throw Error('登录身份已变化');
  const batch=[];for(const row of source.children){if(!row.matches('.post-list-item'))continue;const id=key(row);if(!id)throw Error('帖子链接不完整');if(seen.has(id))continue;
   const copy=doc.importNode(row,true);copy.querySelectorAll('script,iframe,object,embed,form,input,button,style').forEach(n=>n.remove());for(const n of [copy,...copy.querySelectorAll('*')]){for(const a of [...n.attributes])if(a.name.startsWith('on')||a.name==='id'||a.name==='srcdoc')n.removeAttribute(a.name);for(const a of ['href','src'])if(n.hasAttribute(a)){const target=new URL(n.getAttribute(a),url);if(!['http:','https:'].includes(target.protocol))n.removeAttribute(a);else n.setAttribute(a,target.href);}if(n.tagName==='IMG'){n.loading='lazy';n.decoding='async';}}batch.push([id,copy]);
  }
  for(const [id,n]of batch){seen.add(id);appended.push(n);list.append(n);}visited.add(url);next=paginationNext(parsed,url);status('');afterChange();
 }catch(e){if(token===generation){failed=true;status('重试加载',true,e.message);}}finally{if(token===generation){busy=false;controller=null;}}}
 function reset(){generation++;controller?.abort();controller=null;busy=false;for(const n of appended)n.remove();appended.length=0;seen.clear();visited.clear();control?.remove();control=list=null;next=null;enabled=false;failed=false;}
 function sync(on){if(!on||!doc.documentElement.hasAttribute('data-flow-style')||doc.documentElement.hasAttribute('data-flow-preview-frame')){if(list)reset();return;}if(list?.isConnected&&win.location.href===path&&marker===account()){enabled=true;return;}if(list)reset();const target=doc.querySelector('ul.post-list:not(.topic-carousel-panel)');if(!target)return;list=target;path=win.location.href;marker=account();enabled=true;for(const row of list.children){const id=key(row);if(id)seen.add(id);}visited.add(path);next=paginationNext(doc,path);control=doc.createElement('div');control.className='flow-pagination-status';control.dataset.flowOwned='';control.hidden=true;list.after(control);}
 win.addEventListener('scroll',()=>{if(!failed&&enabled&&list&&next&&list.getBoundingClientRect().bottom<win.innerHeight+350)load();},{passive:true});
 return {sync,reset,load,inspect:()=>({next,busy,appended:appended.length})};
}
