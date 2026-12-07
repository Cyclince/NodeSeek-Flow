// Explicit opt-in only: native title attributes outside these controls are untouched.
export function flowTooltips(doc,{enabled=()=>true}={}){
 const w=doc.defaultView;let target=null,bubble=null,dismissed=null,observer=null;
 const eligible=node=>node?.isConnected&&enabled()&&!node.disabled&&node.getAttribute('aria-disabled')!=='true'&&!node.closest('[hidden],dialog:not([open])')&&node.dataset.flowTip&&(!node.dataset.flowTipMaxWidth||w.innerWidth<=Number(node.dataset.flowTipMaxWidth));
 function hide(){
  observer?.disconnect();observer=null;
  if(target&&bubble){const ids=(target.getAttribute('aria-describedby')||'').split(/\s+/).filter(id=>id&&id!==bubble.id);if(ids.length)target.setAttribute('aria-describedby',ids.join(' '));else target.removeAttribute('aria-describedby');}
  bubble?.remove();bubble=null;target=null;
 }
 function show(node){
  if(node===target)return;
  hide();if(node===dismissed||!eligible(node))return;
  target=node;bubble=doc.createElement('div');bubble.className='flow-action-tooltip';bubble.id='flow-action-tooltip';bubble.dataset.flowOwned='';bubble.setAttribute('role','tooltip');bubble.textContent=node.dataset.flowTip;
  // A manual popover stays above modal dialogs and outside scroll clipping.
  bubble.setAttribute('popover','manual');doc.body.append(bubble);
  if(typeof bubble.showPopover==='function')bubble.showPopover();
  else{bubble.removeAttribute('popover');(node.closest('dialog[open]')||doc.body).append(bubble);}
  const r=node.getBoundingClientRect(),b=bubble.getBoundingClientRect(),left=Math.max(8,Math.min(w.innerWidth-b.width-8,r.left+(r.width-b.width)/2));
  const beside=node.dataset.flowTipSide==='left'&&r.left-b.width-8>=8;
  bubble.style.left=(beside?r.left-b.width-8:left)+'px';bubble.style.top=(beside?Math.max(8,Math.min(w.innerHeight-b.height-8,r.top+(r.height-b.height)/2)):(r.top-b.height-6>=8?r.top-b.height-6:Math.min(w.innerHeight-b.height-8,r.bottom+6)))+'px';
  node.setAttribute('aria-describedby',[(node.getAttribute('aria-describedby')||''),bubble.id].filter(Boolean).join(' '));
  observer=new w.MutationObserver(()=>{if(!eligible(node)||bubble?.textContent!==node.dataset.flowTip)hide();});
  observer.observe(doc.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['data-flow-tip-side','data-flow-tip','data-flow-tip-max-width','disabled','aria-disabled','hidden','open','data-flow-style']});
 }
 const control=e=>e.target.closest?.('[data-flow-tip]');
 function enter(e){if(e.pointerType==='touch')return;const n=control(e);if(n&&!n.contains(e.relatedTarget)){dismissed=null;show(n);}}
 function leave(e){const n=control(e);if(n&&!n.contains(e.relatedTarget)){if(n===target)hide();if(n===dismissed)dismissed=null;}}
 function focus(e){const n=control(e);if(n?.matches(':focus-visible')){dismissed=null;show(n);}}
 function key(e){if(e.key==='Escape'&&target){dismissed=target;hide();}}
 const events={pointerover:enter,pointerout:leave,focusin:focus,focusout:leave,keydown:key,pointerdown:hide,scroll:hide};
 for(const [name,fn]of Object.entries(events))doc.addEventListener(name,fn,true);
 w.addEventListener('resize',hide);w.addEventListener('pagehide',hide);
 return{hide,destroy(){hide();for(const[name,fn]of Object.entries(events))doc.removeEventListener(name,fn,true);w.removeEventListener('resize',hide);w.removeEventListener('pagehide',hide);}};
}
