// Adapt presentation without replacing native state or handlers.

export function notificationAppearance(doc){
  const marks=new Map(),textWraps=new Map(),loadingAttrs=new Map(),pendingViews=new Map();
  function clearLoading(node,attrs){for(const [name,value]of attrs)value===null?node.removeAttribute(name):node.setAttribute(name,value);loadingAttrs.delete(node);}
  function reset(){for(const status of pendingViews.values())status.remove();pendingViews.clear();for(const [node,attrs]of loadingAttrs)clearLoading(node,attrs);for(const [text,span]of textWraps)if(text.parentNode===span)span.replaceWith(text);textWraps.clear();for(const [node,names]of marks)for(const name of names)node.classList.remove(name);marks.clear();}
  function sync(){
    const wanted=new Map();
    const add=(node,name)=>{if(!node)return;if(!wanted.has(node))wanted.set(node,new Set());wanted.get(node).add(name);};
    const loading=node=>{
      if(!node?.matches('div,p,span')||node.childElementCount!==0||!/^Loading(?:\.{3}|…)?$|^加载中(?:\.{3}|…)?$/i.test(node.textContent.trim()))return;
      add(node,'flow-notification-loading');
      if(!loadingAttrs.has(node))loadingAttrs.set(node,['role','aria-label'].map(name=>[name,node.getAttribute(name)]));
      if(node.getAttribute('role')!=='status')node.setAttribute('role','status');
      if(node.getAttribute('aria-label')!=='加载中')node.setAttribute('aria-label','加载中');
    };
    if(/^\/notification\/?$/.test(doc.location.pathname)){
      const panel=doc.querySelector('#nsk-frame .nsk-notification');
      if(panel){
        for(const [text,span]of textWraps)if(!panel.contains(span)||text.parentNode!==span){if(text.parentNode===span)span.replaceWith(text);textWraps.delete(text);}
        for(const body of panel.querySelectorAll('.reply-item>div:nth-child(2)'))for(const text of [...body.childNodes])if(text.nodeType===3&&text.textContent.trim()){
          const span=doc.createElement('span');span.className='flow-notification-context';text.before(span);span.append(text);textWraps.set(text,span);
        }
        const content=panel.querySelector(':scope>div:not(.app-switch):not([data-flow-owned])');
        add(content,'flow-notification-content');
        // Only a top-level native placeholder; never match message bodies/editors.
        for(const node of [content,...(content?.children||[]),...(content?.querySelectorAll(':scope>.talk-list>div,:scope>.reply-container>div')||[])])loading(node);
        for(const wrap of content?.children||[])if(wrap.matches('div')&&wrap.querySelector(':scope>button')?.textContent.trim()==='全部标为已读')add(wrap,'flow-notification-read');
        for(const row of panel.querySelectorAll('.message-item')){
          if([...row.children].some(n=>n.matches('a')&&n.style.order==='2'))add(row,'flow-message-own');
        }
        // Use the system account ID to select its layout.

        const route=new URLSearchParams(doc.location.hash.split('?')[1]||'');
        const heading=content?.querySelector(':scope>.app-switch>.app-title b'),messages=content?.querySelector(':scope>.message-wrapper');
        // Native talk renders its empty heading/editor before recipient and history.
        // Never hide real messages, a native error, or an empty conversation with a name.
        const pending=route.get('mode')==='talk'&&/^\d+$/.test(route.get('to')||'')&&heading&&!heading.textContent.trim()&&messages&&!messages.children.length&&!messages.textContent.trim();
        if(pending){
          add(content,'flow-conversation-pending');
          if(!pendingViews.has(content)){const status=doc.createElement('div');status.className='flow-conversation-loading flow-notification-loading';status.setAttribute('role','status');status.setAttribute('aria-label','加载中');status.textContent='加载中…';content.append(status);pendingViews.set(content,status);}
        }
        if(route.get('mode')==='talk'&&route.get('to')==='5230'&&content?.querySelector('.app-switch .app-title b')?.textContent.trim()==='系统通知')add(content,'flow-system-notifications');
      }
    }
    // Inspect only shallow route placeholders.

    if(/^\/space\/\d+\/?$/.test(doc.location.pathname)){
      for(const node of doc.querySelectorAll('#nsk-frame .selector>div:not(.hr),#nsk-frame .selector>div:not(.hr)>:is(div,p,span)')){
        if(!node.closest('.discussion-wrapper,.discussion-item,.readme,.card-block,.nsk-pager'))loading(node);
      }
    }
    for(const [node,status]of pendingViews)if(!wanted.get(node)?.has('flow-conversation-pending')){status.remove();pendingViews.delete(node);}
    for(const [node,attrs]of loadingAttrs)if(!wanted.get(node)?.has('flow-notification-loading'))clearLoading(node,attrs);
    for(const [node,names]of marks)for(const name of names)if(!wanted.get(node)?.has(name))node.classList.remove(name);
    for(const [node,names]of wanted)for(const name of names)if(!node.classList.contains(name))node.classList.add(name);
    marks.clear();for(const [node,names]of wanted)marks.set(node,names);
  }
  return {sync,reset};
}
