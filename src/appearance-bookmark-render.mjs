import {cbTags,cbHttp,cbCheckSnapshot} from './bookmark-snapshot.mjs';
function cbShowImage(button,img){
  const doc=button.ownerDocument,dialog=doc.createElement('dialog'),head=doc.createElement('header'),title=doc.createElement('strong'),close=doc.createElement('button'),frame=doc.createElement('div'),full=doc.createElement('img');
  dialog.dataset.flowOwned='';dialog.className='flow-cb-viewer';dialog.setAttribute('aria-label',img.alt||'查看图片');
  title.textContent=img.alt||'查看图片';close.textContent='关闭';close.type='button';close.autofocus=true;close.onclick=()=>dialog.close();
  full.alt=img.alt;full.src=img.src;frame.className='flow-cb-image-frame';frame.tabIndex=0;head.append(title,close);frame.append(full);dialog.append(head,frame);
  doc.body.append(dialog);dialog.addEventListener('close',()=>{dialog.remove();if(button.isConnected)button.focus({preventScroll:true});},{once:true});
  dialog.onclick=e=>{if(e.target===dialog)dialog.close();};dialog.showModal();
}
export function renderBookmarkBody(host,s){
  cbCheckSnapshot(s);
  const doc=host.ownerDocument,rich=doc.createElement('div');rich.className='flow-cb-rich';
  function create(n){
    if(typeof n==='string')return doc.createTextNode(n);
    if(n.t==='media'){
      const m=s.media[n.i],src=s.v===2?m.url:'data:'+m.mime+';base64,'+m.data,kind=s.v===2?m.kind:m.mime.split('/')[0];
      if(kind!=='image'){
        const el=doc.createElement(kind);el.src=src;el.controls=!n.sticker;el.preload='metadata';
        if(n.sticker){el.className='flow-cb-sticker';el.loop=true;el.muted=true;el.autoplay=true;el.playsInline=true;}
        el.setAttribute('aria-label',n.alt||'评论附件');return el;
      }
      const b=doc.createElement('button'),im=doc.createElement('img');b.type='button';b.className='flow-cb-media'+(n.sticker?' flow-cb-sticker':'');b.setAttribute('aria-haspopup','dialog');
      im.alt=n.alt|| (n.sticker?'表情':'评论图片');im.loading='lazy';b.setAttribute('aria-label','查看图片：'+im.alt);
      im.addEventListener('load',()=>{if(!n.sticker&&im.naturalHeight>im.naturalWidth*2){b.classList.add('flow-cb-tall');b.setAttribute('aria-label','查看长图：'+im.alt);}});
      im.src=src;b.append(im);return b;
    }
    const el=doc.createElement(cbTags.has(n.t)?n.t:'span');
    if(n.t==='a'&&cbHttp(n.href))el.href=n.href;
    for(const c of n.c)el.append(create(c));return el;
  }
  for(const n of s.nodes)rich.append(create(n));
  // Split the real DOM rather than duplicating media or losing inline formatting.
  if(Array.from(rich.textContent.trim()).length>180){
    const walk=doc.createTreeWalker(rich,4);let left=150,end;
    while(end=walk.nextNode()){
      const chars=Array.from(end.data);if(chars.length<left){left-=chars.length;continue;}
      const range=doc.createRange();range.selectNodeContents(rich);range.setStart(end,chars.slice(0,left).join('').length);
      const rest=range.extractContents();const more=doc.createElement('details'),summary=doc.createElement('summary');
      summary.textContent='展开全文';more.className='flow-cb-more';more.addEventListener('toggle',()=>{summary.textContent=more.open?'收起全文':'展开全文';});
      more.append(summary,rest);rich.append(more);break;
    }
  }
  rich.addEventListener('click',e=>{const b=e.target.closest('.flow-cb-media');if(b)cbShowImage(b,b.querySelector('img'));});
  host.replaceChildren(rich);
}
