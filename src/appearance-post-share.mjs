import {freezeSharePost,rasterizeSharePost,shareImageName} from './post-share-capture.mjs';
import {postShareAssetReader} from './post-share-asset-client.mjs';
import {showFlowScrollLockedDialog} from './appearance-dom.mjs';

export function appearancePostShare(doc,{accountOf=()=>'',capture=rasterizeSharePost,freeze=freezeSharePost}={}) {
  const win=doc.defaultView;
  const glyph={share:'<path d="m14 4 7 7-7 7v-4c-5 0-8 2-11 6 0-7 4-12 11-12V4Z"/>',copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',save:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>'};
  const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true">${glyph[name]}</svg>`;
  let active=false,button=null,dialog=null,source=null,owner='',route='',epoch=0,controller=null,host=null,png=null,url='',busy=false,timeout=0,sessionOpen=false,layout=null;
  const downloadURLs=new Map();
  const labelTimers=new Map();
  const query=s=>dialog?.querySelector(s);
  function allowedCopy(){return !!win.navigator.clipboard?.write&&!!win.ClipboardItem&&(!doc.permissionsPolicy||doc.permissionsPolicy.allowsFeature('clipboard-write'));}
  function buildDialog(){
    dialog=doc.createElement('dialog');dialog.className='flow-share-dialog';dialog.dataset.flowShare='';dialog.setAttribute('aria-label','图片预览');dialog.tabIndex=-1;
    dialog.innerHTML=`<button class="flow-share-close" type="button" aria-label="关闭分享预览">${icon('close')}</button>
      <div class="flow-share-scroller" tabindex="0" role="region" aria-label="图片预览区域"><div class="flow-share-state" role="status" aria-live="polite"><span class="flow-share-spinner" aria-hidden="true"></span><p>正在生成图片…</p><button type="button" class="flow-share-button flow-share-retry" hidden>重新生成</button></div><img class="flow-share-image" alt="帖子分享图片预览" hidden></div>
      <footer class="flow-share-footer"><span class="flow-share-feedback" role="status" aria-live="polite"></span><div class="flow-share-actions"><button type="button" class="flow-share-button flow-share-copy" disabled>${icon('copy')}<span>复制图片</span></button><button type="button" class="flow-share-button flow-share-primary flow-share-save" disabled>${icon('save')}<span>保存图片</span></button></div></footer>`;
    doc.body.append(dialog);
    query('.flow-share-close').addEventListener('click',closeDialog);
    query('.flow-share-retry').addEventListener('click',()=>void generate());
    query('.flow-share-copy').addEventListener('click',()=>void copy());
    query('.flow-share-save').addEventListener('click',save);
    dialog.addEventListener('close',()=>{if(!dialog?.open)cleanup();});
    dialog.addEventListener('cancel',event=>{event.preventDefault();closeDialog();});
    dialog.addEventListener('keydown',event=>{if(event.key!=='Tab')return;const buttons=[...dialog.querySelectorAll('button:not(:disabled),[tabindex="0"]')].filter(b=>b.getClientRects().length),first=buttons[0],last=buttons.at(-1);if(event.shiftKey&&doc.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&doc.activeElement===last){event.preventDefault();first?.focus();}});
    dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)closeDialog();});
  }
  function status(text,error=false){const el=query('.flow-share-feedback');if(el){el.textContent=text;el.toggleAttribute('data-error',error);}}
  function label(kind,text,restore=false){win.clearTimeout(labelTimers.get(kind));const span=query(`.flow-share-${kind} span`);if(span)span.textContent=text;if(restore)labelTimers.set(kind,win.setTimeout(()=>{if(span?.isConnected)span.textContent=kind==='copy'?'复制图片':'保存图片';},1800));}
  function lock(value){busy=value;query('.flow-share-save').disabled=value||!png;query('.flow-share-copy').disabled=value||!png||!allowedCopy();}
  function closeDialog(){if(dialog?.open)dialog.close();cleanup();}
  function fitDialog(){
    if(!layout)return;
    const narrow=win.innerWidth<=600,gutter=narrow?16:24,frame=2*gutter+2;
    const width=Math.min(Math.ceil(layout.width)+frame,win.innerWidth-(narrow?24:32));
    const scale=Math.min(1,Math.max(1,width-frame)/layout.width);
    dialog.style.setProperty('--share-width',Math.ceil(layout.width)+frame+'px');
    dialog.style.setProperty('--share-height',Math.ceil(Math.max(112,layout.height*scale)+gutter+12+56+2)+'px');
  }
  function cleanup(){
    if(!sessionOpen)return;sessionOpen=false;
    epoch++;controller?.abort();controller=null;win.clearTimeout(timeout);host?.remove();host=null;png=null;
    if(url)win.URL.revokeObjectURL(url);url='';const image=query('.flow-share-image');image?.removeAttribute('src');
    busy=false;layout=null;win.removeEventListener('resize',fitDialog);
    for(const timer of labelTimers.values())win.clearTimeout(timer);labelTimers.clear();label('copy','复制图片');label('save','保存图片');
    if(button?.isConnected)button.focus({preventScroll:true});
  }
  function valid(token){return token===epoch&&active&&dialog?.open&&source?.isConnected&&route===win.location.href&&owner===accountOf(doc);}
  async function generate(){
    controller?.abort();win.clearTimeout(timeout);host?.remove();if(url)win.URL.revokeObjectURL(url);url='';png=null;
    const token=++epoch;controller=new win.AbortController();const signal=controller.signal;
    dialog.dataset.state='generating';status('');lock(true);query('.flow-share-image').hidden=true;query('.flow-share-state').hidden=false;query('.flow-share-spinner').hidden=false;query('.flow-share-state p').textContent='正在生成图片…';query('.flow-share-retry').hidden=true;
    let snapshot;
    try{
      if(!source?.isConnected)throw Error('帖子已变化，请关闭后重试');
      snapshot=freeze(source,{signal,readAsset:postShareAssetReader(win.chrome?.runtime||globalThis.chrome?.runtime,owner)});
      host=doc.createElement('div');host.className='flow-share-capture';host.dataset.flowShare='';host.inert=true;host.setAttribute('aria-hidden','true');host.append(snapshot.root);doc.body.append(host);
      if(!layout?.frozen){layout={width:snapshot.width,height:snapshot.root.getBoundingClientRect().height,frozen:true};fitDialog();}
      const limit=new Promise((_,reject)=>{timeout=win.setTimeout(()=>{controller?.abort();reject(Error('图片生成超时，请检查图片加载后重试'));},25000);});
      const result=await Promise.race([capture(snapshot,{signal}),limit]);
      if(!valid(token))return;
      png=result.blob;url=win.URL.createObjectURL(png);const image=query('.flow-share-image');image.src=url;image.style.width=snapshot.width+'px';await image.decode();if(!valid(token))return;
      image.hidden=false;query('.flow-share-state').hidden=true;dialog.dataset.state='ready';lock(false);
      if(!allowedCopy())status('此浏览器无法复制图片，可保存到本地');
    }catch(error){if(!valid(token))return;if(layout)layout.frozen=true;dialog.dataset.state='error';query('.flow-share-state p').textContent=error?.message?.match(/^[\u4e00-\u9fff]/)?error.message:'部分图片或字体无法导出，请检查加载后重试';query('.flow-share-spinner').hidden=true;query('.flow-share-retry').hidden=false;lock(false);}
    finally{if(token===epoch){win.clearTimeout(timeout);host?.remove();host=null;controller?.abort();controller=null;}}
  }
  function open(){
    if(!active||dialog?.open)return;source=button?.closest('.nsk-post');if(!source?.querySelector('.post-content'))return;
    route=win.location.href;owner=accountOf(doc);
    if(!dialog)buildDialog();dialog.dataset.theme=doc.documentElement.dataset.flowStyle==='dark'?'dark':'light';
    const rect=source.getBoundingClientRect();layout={width:Math.max(1,rect.width),height:rect.height,frozen:false};fitDialog();win.addEventListener('resize',fitDialog);
    sessionOpen=true;showFlowScrollLockedDialog(dialog);dialog.focus({preventScroll:true});void generate();
  }
  async function copy(){
    if(!png||busy||!allowedCopy())return;const token=epoch;lock(true);status('');label('copy','复制中…');
    try{await win.navigator.clipboard.write([new win.ClipboardItem({'image/png':png})]);if(valid(token))label('copy','已复制',true);}
    catch{if(valid(token)){label('copy','复制图片');status('复制失败，请重试或保存图片',true);}}
    finally{if(valid(token))lock(false);}
  }
  function save(){
    if(!png||busy)return;
    try{const href=win.URL.createObjectURL(png),a=doc.createElement('a');a.href=href;a.download=shareImageName(new win.Date());a.hidden=true;doc.body.append(a);a.click();a.remove();downloadURLs.set(href,win.setTimeout(()=>{win.URL.revokeObjectURL(href);downloadURLs.delete(href);},60000));status('');label('save','已保存',true);}
    catch{status('保存失败，请重试',true);}
  }
  function reset(){active=false;if(dialog?.open)closeDialog();else if(host)cleanup();button?.remove();button=null;dialog?.remove();dialog=null;source=null;for(const [href,timer]of downloadURLs){win.clearTimeout(timer);win.URL.revokeObjectURL(href);}downloadURLs.clear();}
  function sync(enabled=true){
    if(!enabled||!/^\/post-[1-9]\d*-\d+\/?$/.test(win.location.pathname)){reset();return;}
    const post=doc.querySelector('.nsk-post'),menu=post?.querySelector('.content-item>.comment-menu,:scope>.comment-menu');
    if(!post?.querySelector('.post-content')||!menu){reset();return;}
    if(dialog?.open&&(source!==post||route!==win.location.href||owner!==accountOf(doc)))closeDialog();active=true;
    if(!button){button=doc.createElement('button');button.type='button';button.className='flow-share-entry';button.dataset.flowShare='';button.innerHTML=icon('share')+'<span>分享帖子</span>';button.addEventListener('click',open);}
    const block=menu.querySelector(':scope>.flow-lf-detail');if(block){if(block.nextSibling!==button)block.after(button);}else if(button.parentNode!==menu||menu.firstChild!==button)menu.prepend(button);
  }
  return {sync,reset};
}
