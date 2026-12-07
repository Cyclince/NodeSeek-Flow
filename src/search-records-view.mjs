export function searchRecordsViewMount(root,{adapter,settings=false,manage=false,onPick=()=>{},isUserEvent=e=>e.isTrusted}={}){
 const limitTip='同步控制搜索弹框和此处的显示数量，不删除超出记录';
 const limits=[10,20,50,100],scopes=[['post','帖子'],['user','用户'],['google','谷歌']];
 const categoryOptions=r=>{const rows=data.origins?.[r.origin]?.categories||data.categories||[['all','全部']];return r.category&&!rows.some(([v])=>v===r.category)?[...rows,[r.category,r.category]]:rows;};
 const ordered=data=>data.records.filter(r=>r.pin>0).sort((a,b)=>b.pin-a.pin).concat(data.records.filter(r=>!r.pin));
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const shapes={search:'M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',x:'m6 6 12 12 M18 6 6 18',pin:'m8 3 8 0-1 6 4 4H5l4-4Z M12 13v8',edit:'m16 4 4 4 M4 20l4-1L20 7a2.1 2.1 0 0 0-3-3L5 16Z',trash:'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',post:'M4 4h16v13H9l-5 4Z',user:'M8 8a4 4 0 1 0 8 0 4 4 0 0 0-8 0 M4 21v-2a8 8 0 0 1 16 0v2',google:'M14 3h7v7 M10 14 21 3 M10 3H3v18h18v-7'};
  const svg=name=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${shapes[name]||shapes.search}"/></svg>`;
  const identity=r=>JSON.stringify([r.query,r.scope,r.scope==='post'?r.category:null]);
  const label=r=>r.scope==='post'?(categoryOptions(r).find(([v])=>v===r.category)?.[1]||r.category||'帖子'):scopes.find(([s])=>s===r.scope)?.[1];
    let data={limit:20,records:[],origins:{}},loaded=false,pending=false,managing=manage,edit=null,clearing=null,error='',disposed=false;
    const options=(items,value)=>items.map(([v,t])=>`<option value="${esc(v)}"${v===value?' selected':''}>${esc(t)}</option>`).join('');
    function focus(selector){(root.querySelector(selector)||root.querySelector('[data-hr-manage]'))?.focus({preventScroll:true});}
    const iconButton=(action,id,name,caption,active=false)=>`<button type="button" class="shr-icon${active?' is-pinned':''}${action==='delete'?' shr-danger':''}" data-hr-${action}="${esc(id)}" aria-label="${esc(caption)}" data-flow-tip="${esc(caption.split('：')[0])}"${action==='pin'?` aria-pressed="${active}"`:''}>${svg(name)}</button>`;
    function chip(r){return `<div class="shr-chip" data-record-id="${esc(r.id)}"><button type="button" class="shr-pick" data-history-pick="${esc(r.id)}" aria-label="${esc((r.pin?'已置顶，':'')+r.query+' · '+label(r))}"${settings?' data-settings-pick':''}>${r.pin?`<span class="shr-pin-mark" aria-label="已置顶">${svg('pin')}</span>`:''}<span class="shr-keyword">${esc(r.query)}</span><span class="shr-tag">${esc(label(r))}</span></button>${managing?`<div class="shr-actions">${iconButton('edit',r.id,'edit','编辑：'+r.query)}${iconButton('pin',r.id,'pin',(r.pin?'取消置顶':'置顶')+'：'+r.query,!!r.pin)}${iconButton('delete',r.id,'trash','删除：'+r.query)}</div>`:`<button type="button" class="shr-hover-delete" data-hr-delete="${esc(r.id)}" aria-label="删除：${esc(r.query)}">${svg('x')}</button>`}</div>`;}
    function editor(){return `<form class="shr-editor" data-hr-editor data-record-id="${esc(edit.id)}"><label class="shr-query-label">关键词<input name="query" aria-label="编辑关键词" autocomplete="off" value="${esc(edit.query)}"></label><div class="shr-edit-bottom"><label>范围<select name="scope" aria-label="编辑搜索范围">${options(scopes,edit.scope)}</select></label><label data-hr-category${edit.scope!=='post'?' hidden':''}>分类<select name="category" aria-label="编辑帖子分类">${options(categoryOptions(edit),edit.category||'all')}</select></label><div class="shr-edit-actions"><button type="button" class="shr-text" data-hr-cancel>取消</button><button type="submit" class="shr-save">保存</button></div></div><p class="shr-error" role="alert"${error?'':' hidden'}>${esc(error)}</p></form>`;}
    function renderList({resetScroll=false}={}){
      const list=root.querySelector('.shr-list');if(!list)return;
      const top=resetScroll?0:list.scrollTop;
      const shown=ordered(data).slice(0,data.limit);
      list.innerHTML=(clearing?clearConfirmation():'')+(shown.length?shown.map(r=>edit?.id===r.id?editor():chip(r)).join(''):'<p class="shr-empty">暂无搜索记录</p>');
      list.scrollTop=top;
      root.querySelector('[data-hr-clear]').disabled=!data.records.some(r=>!r.pin);
      if(!loaded)root.querySelectorAll('button,input,select').forEach(n=>n.disabled=true);
      root.dataset.managing=String(managing);const manageButton=root.querySelector('[data-hr-manage]');manageButton.textContent=managing?'完成':'管理';manageButton.setAttribute('aria-pressed',String(managing));
    }
    function render(){
      const top=root.querySelector('.shr-list')?.scrollTop||0;
      root.classList.add('shr');if(settings)root.classList.add('shr-settings');
      root.innerHTML=`<div class="shr-toolbar">${settings?'<h3 class="shr-title">搜索记录</h3>':'<span class="shr-title">搜索记录</span>'}<div class="shr-tools">${settings?`<label class="shr-limit"><span data-flow-tip="${limitTip}">最多显示</span><select data-hr-limit data-flow-tip="${limitTip}" aria-label="搜索弹框和设置页最多显示的搜索记录数量">${limits.map(n=>`<option value="${n}"${data.limit===n?' selected':''}>${n} 条</option>`).join('')}</select></label>`:''}<button type="button" class="shr-text" data-hr-manage aria-pressed="${managing}">${managing?'完成':'管理'}</button><button type="button" class="shr-text shr-clear" data-hr-clear>清空</button></div></div><div class="shr-list" role="region" aria-label="搜索记录" tabindex="0"></div><p class="shr-notice" role="alert" hidden></p>`;
      renderList();root.querySelector('.shr-list').scrollTop=top;
    }
    function clearConfirmation(){const count=data.records.filter(r=>clearing.some(e=>e.id===r.id)&&!r.pin).length,pins=data.records.filter(r=>r.pin).length;return `<div class="shr-clear-confirmation" data-hr-clear-confirmation role="group" aria-label="确认清空搜索记录"><span>清空 ${count} 条记录，保留 ${pins} 条置顶？</span><div><button type="button" class="shr-text" data-hr-clear-cancel>取消</button><button type="button" class="shr-clear-confirm" data-hr-clear-confirm>确认清空</button></div></div>`;}
    function notice(message){const node=root.querySelector('.shr-notice');node.textContent=message;node.hidden=!message;}
    async function refresh(){if(disposed||pending)return;try{const next=await adapter.get();if(disposed)return;data=next;if(!loaded){loaded=true;render();return;}if(edit&&!data.records.some(r=>r.id===edit.id))edit=null;const limit=root.querySelector('[data-hr-limit]');if(limit)limit.value=String(data.limit);if(!edit)renderList();}catch(e){if(!disposed)notice(e.message);}}
    async function mutate(op,payload){if(pending||disposed)return false;pending=true;root.setAttribute('aria-busy','true');try{const next=await adapter.command(op,payload);if(disposed)return false;data=next;notice('');return true;}catch(e){if(!disposed)notice(e.message);return false;}finally{pending=false;root.removeAttribute('aria-busy');}}
    function beginEdit(id){clearing=null;const r=data.records.find(r=>r.id===id);if(!r)return;edit={...r};error='';renderList();focus('[name=query]');root.querySelector('[data-hr-editor]')?.scrollIntoView?.({block:'nearest'});}
    function cancel(){const id=edit?.id;edit=null;error='';renderList();focus(`[data-hr-edit="${id}"]`);}
    const click=async e=>{
      const b=e.target.closest('button');if(!b||!root.contains(b)||!isUserEvent(e))return;e.stopPropagation();if(pending)return;
      if(b.hasAttribute('data-hr-clear')){edit=null;clearing=data.records.filter(r=>!r.pin).map(r=>({id:r.id,revision:r.revision}));renderList({resetScroll:true});focus('[data-hr-clear-cancel]');}
      if(b.hasAttribute('data-hr-clear-cancel')){clearing=null;renderList();focus('[data-hr-clear]');}
      if(b.hasAttribute('data-hr-clear-confirm')){const ids=clearing||[];if(await mutate('clear',{entries:ids})){clearing=null;renderList({resetScroll:true});focus('[data-hr-manage]');}}
      if(b.hasAttribute('data-hr-manage')){managing=!managing;edit=null;clearing=null;renderList();focus('[data-hr-manage]');}
      if(b.dataset.hrEdit)beginEdit(b.dataset.hrEdit);
      if(b.hasAttribute('data-hr-cancel'))cancel();
      if(b.dataset.hrPin){clearing=null;const id=b.dataset.hrPin,r=data.records.find(r=>r.id===id);edit=null;if(r&&await mutate('pin',{id,expected:r.revision,pinned:!r.pin})){renderList({resetScroll:true});focus(`[data-hr-pin="${id}"]`);}}
      if(b.dataset.hrDelete){clearing=null;const id=b.dataset.hrDelete,r=data.records.find(r=>r.id===id),ids=[...root.querySelectorAll('[data-hr-delete]')].map(n=>n.dataset.hrDelete),i=ids.indexOf(id);edit=null;if(r&&await mutate('delete',{id,expected:r.revision})){renderList();const nodes=root.querySelectorAll('[data-hr-delete]');(nodes[Math.min(i,nodes.length-1)]||root.querySelector('[data-hr-manage]')).focus({preventScroll:true});}}
      if(b.dataset.historyPick){const r=data.records.find(r=>r.id===b.dataset.historyPick);if(settings){if(!managing){managing=true;renderList();}beginEdit(r.id);}else if(r)onPick({...r});}
    };
    const input=e=>{if(edit&&e.target.name==='query')edit.query=e.target.value;};
    const changed=async e=>{
      if(e.target.hasAttribute('data-hr-limit')){edit=null;if(await mutate('limit',{limit:Number(e.target.value)}))renderList({resetScroll:true});else e.target.value=String(data.limit);}
      if(edit&&e.target.name==='scope'){edit.scope=e.target.value;root.querySelector('[data-hr-category]').hidden=edit.scope!=='post';}
      if(edit&&e.target.name==='category')edit.category=e.target.value;
    };
    const submit=async e=>{
      if(!e.target.matches('[data-hr-editor]')||!isUserEvent(e))return;e.preventDefault();e.stopPropagation();if(pending||!edit)return;
      const form=e.target,value={query:form.elements.query.value.trim(),scope:form.elements.scope.value,category:form.elements.scope.value==='post'?form.elements.category.value:null};
      if(!value.query){error='请输入关键词';renderList();focus('[name=query]');return;}
      const id=edit.id;if(await mutate('edit',{id,expected:edit.revision,value})){edit=null;error='';renderList();focus(`[data-hr-edit="${id}"]`);}
    };
    const keydown=e=>{if(!isUserEvent(e))return;if(e.key!=='Escape')return;if(edit){e.preventDefault();e.stopPropagation();cancel();}else if(clearing){e.preventDefault();e.stopPropagation();clearing=null;renderList();focus('[data-hr-clear]');}else if(managing){e.preventDefault();e.stopPropagation();managing=false;renderList();focus('[data-hr-manage]');}};
    render();
    root.addEventListener('click',click);root.addEventListener('input',input);root.addEventListener('change',changed);root.addEventListener('submit',submit);root.addEventListener('keydown',keydown);
    const unsubscribe=adapter.subscribe(refresh);
    const ready=adapter.get().then(next=>{if(!disposed){data=next;loaded=true;render();}return true;},e=>{if(!disposed)notice(e.message);return false;});
    return {ready,refresh,setManaging(value){managing=!!value;edit=null;clearing=null;renderList();},dispose(){disposed=true;root.removeEventListener('click',click);root.removeEventListener('input',input);root.removeEventListener('change',changed);root.removeEventListener('submit',submit);root.removeEventListener('keydown',keydown);unsubscribe?.();}};
}
