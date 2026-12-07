// Controls act on the existing editor; no draft or send operation is replaced.
export function messageEditorTools(root,cm,tabs){
 const d=root.ownerDocument,header=d.createElement('div'),tools=d.createElement('div');
 header.className='flow-compose-header';tools.className='flow-compose-window-tools';
 const hint=d.createElement('span');hint.className='flow-compose-markdown-hint';hint.textContent='支持markdown语法';tools.append(hint);
 const originalLines=cm.getOption?.('lineNumbers')??true;let lines=!!originalLines,box=true,full=false,host=null;
 const paths={lines:'<path d="M10 5h11M10 12h11M10 19h11M3 3h2v5M3 8h4M3 12h3v2H3v3h4M3 20h4"/>',tools:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V3h8v4M3 12h18M9 11v4m6-4v4"/>',full:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M3 3l6 6m12-6-6 6M3 21l6-6m12 6-6-6"/>'};
 const buttons={};
 function paint(){for(const [key,on]of [['lines',lines],['tools',box],['full',full]])buttons[key].setAttribute('aria-pressed',String(on));buttons.full.setAttribute('aria-label',full?'退出全屏':'全屏');buttons.full.dataset.flowTip=full?'退出全屏':'全屏';}
 function fullscreen(on){
  full=on;root.classList.toggle('flow-compose-fullscreen',on);
  if(on){host=root.closest('dialog');host?.classList.add('flow-compose-fullscreen-host');}
  else{host?.classList.remove('flow-compose-fullscreen-host');host=null;}
  paint();cm.refresh?.();
 }
 for(const [key,label]of [['lines','行号'],['tools','工具栏'],['full','全屏']]){
  const b=d.createElement('button');b.type='button';b.dataset.flowComposeTool=key;b.setAttribute('aria-label',label);b.dataset.flowTip=label;
  b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">'+paths[key]+'</svg>';
  b.addEventListener('mousedown',e=>e.preventDefault());
  b.addEventListener('click',()=>{if(key==='lines'){lines=!lines;cm.setOption?.('lineNumbers',lines);}else if(key==='tools'){box=!box;root.classList.toggle('flow-compose-toolbox-off',!box);}else fullscreen(!full);paint();cm.refresh?.();});
  buttons[key]=b;tools.append(b);
 }
 tabs.before(header);header.append(tabs,tools);paint();
 const escape=e=>{if(!full||e.key!=='Escape'||e.isComposing||root.querySelector('.flow-compose-expressions [aria-expanded=true]')||[...d.querySelectorAll('dialog[open]')].some(n=>n!==host))return;e.preventDefault();e.stopPropagation();fullscreen(false);buttons.full.focus({preventScroll:true});};
 d.addEventListener('keydown',escape,true);
 return {reset(){fullscreen(false);d.removeEventListener('keydown',escape,true);root.classList.remove('flow-compose-toolbox-off');cm.setOption?.('lineNumbers',originalLines);if(header.parentNode)header.before(tabs);header.remove();}};
}
