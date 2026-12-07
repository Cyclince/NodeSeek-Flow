// Local presentation only: preserve native content, listeners and order; no storage/network.
export function contentDisclosure(doc){
  const win=doc.defaultView,records=new Map(),dirty=new Set();let active=false,serial=0,frame=0,printing=false,readingSize;
  // Read heights together before toggling any classes; only affected bodies participate.
  function measureBatch(batch){const reads=[];for(const r of batch)if(r.node.isConnected)reads.push([r,r.node.scrollHeight]);for(const [r,height] of reads)measure(r,height);}
  function schedule(r){if(!r||!win.requestAnimationFrame)return;dirty.add(r);if(!frame)frame=win.requestAnimationFrame(()=>{frame=0;const batch=[...dirty];dirty.clear();measureBatch(batch);});}
  function scheduleAll(){for(const r of records.values())schedule(r);}
  function loaded(e){schedule(records.get(e.currentTarget));}
  function owner(n){for(;n;n=n.parentNode){const r=records.get(n);if(r)return r;}}
  const resize=win.ResizeObserver?new win.ResizeObserver(entries=>{for(const e of entries)schedule(owner(e.target));}):null;
  function observeChildren(r){if(!resize)return;const next=new Set(r.node.children);for(const c of r.watched)if(!next.has(c))resize.unobserve(c);for(const c of next)if(!r.watched.has(c))resize.observe(c);r.watched=next;}
  function mutated(entries){for(const m of entries){const r=owner(m.target);if(!r)continue;if(m.type==='childList'&&m.target===r.node)observeChildren(r);schedule(r);}}
  const changes=new win.MutationObserver(mutated),watch={childList:true,subtree:true,characterData:true};
  function set(r,expanded){
    r.expanded=expanded;r.node.classList.toggle('flow-content-collapsed',!expanded&&r.long);
    if(!expanded&&r.long)r.node.setAttribute('inert','');else if(r.inert===null)r.node.removeAttribute('inert');else r.node.setAttribute('inert',r.inert);
    r.button.setAttribute('aria-expanded',String(expanded));r.button.textContent=(expanded?'收起':'展开')+(r.context?'上文':'回复');
  }
  function isTarget(r){
    let id;try{id=decodeURIComponent(win.location.hash.slice(1));}catch{return false;}
    const target=id&&doc.getElementById(id);return !!target&&(target===r.node||r.node.contains(target)||target===r.node.closest('.content-item'));
  }
  function measure(r,height){
    const long=height>360;if(r.long===long)return;r.long=long;r.button.hidden=!long;
    if(!long){set(r,true);return;}
    if(!r.initialized){r.initialized=true;set(r,isTarget(r)||r.node.contains(doc.activeElement));}
    if(printing)set(r,true);
  }
  function release(r){
    r.button.remove();r.node.classList.remove('flow-content-collapsed','flow-fold-body','flow-fold-article');
    if(r.inert===null)r.node.removeAttribute('inert');else r.node.setAttribute('inert',r.inert);
    if(!r.id)r.node.removeAttribute('id');
    resize?.unobserve(r.node);for(const c of r.watched)resize?.unobserve(c);
    r.node.removeEventListener('load',loaded,true);dirty.delete(r);records.delete(r.node);
  }
  function expandAll(){for(const r of records.values())if(r.long)set(r,true);}
  function hash(){for(const r of records.values())if(isTarget(r))set(r,true);}
  function find(e){if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f')expandAll();}
  function beforePrint(){printing=true;for(const r of records.values()){r.printExpanded=r.expanded;set(r,true);}}
  function afterPrint(){printing=false;for(const r of records.values())set(r,r.printExpanded??true);}
  function sync(){
    if(doc.documentElement.dataset.flowCollapseLong==='false'||!/^\/post-\d+-\d+\/?$/.test(win.location.pathname)){reset();return;}
    if(!active){active=true;win.addEventListener('resize',scheduleAll);win.addEventListener('hashchange',hash);win.addEventListener('beforeprint',beforePrint);win.addEventListener('afterprint',afterPrint);doc.addEventListener('keydown',find,true);}
    const size=doc.documentElement.dataset.flowReadingSize;if(size!==readingSize){readingSize=size;scheduleAll();}
    let removed=false;for(const r of records.values())if(!r.node.isConnected){release(r);removed=true;}
    if(removed){mutated(changes.takeRecords());changes.disconnect();for(const r of records.values())changes.observe(r.node,watch);}
    const added=[];
    for(const node of doc.querySelectorAll('.comments li.content-item>.post-content,.comments .flow-discussion-context-body')){
      if(records.has(node)||node.querySelector('form,textarea,[contenteditable]'))continue;
      const button=doc.createElement('button');
      const r={node,button,context:node.classList.contains('flow-discussion-context-body'),expanded:true,initialized:false,long:null,watched:new Set(),id:node.getAttribute('id'),inert:node.getAttribute('inert')};
      if(!r.id){let id;do{id='flow-content-'+(++serial);}while(doc.getElementById(id));node.id=id;}
      button.type='button';button.className='flow-content-toggle';button.dataset.flowOwned='';button.hidden=true;button.setAttribute('aria-controls',node.id);button.setAttribute('aria-expanded','true');
      node.classList.add('flow-fold-body');
      node.after(button);
      button.addEventListener('click',()=>{set(r,!r.expanded);if(!r.expanded&&node.getBoundingClientRect().top<0)node.scrollIntoView({block:'start',behavior:'instant'});button.focus({preventScroll:true});});
      node.addEventListener('load',loaded,true);records.set(node,r);changes.observe(node,watch);resize?.observe(node);observeChildren(r);added.push(r);
    }
    measureBatch(added);
  }
  function reset(){
    if(frame)win.cancelAnimationFrame(frame);frame=0;dirty.clear();changes.disconnect();resize?.disconnect();
    for(const r of [...records.values()])release(r);
    win.removeEventListener('resize',scheduleAll);win.removeEventListener('hashchange',hash);win.removeEventListener('beforeprint',beforePrint);win.removeEventListener('afterprint',afterPrint);doc.removeEventListener('keydown',find,true);active=false;printing=false;
  }
  return {sync,reset};
}
