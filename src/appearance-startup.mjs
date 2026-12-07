import {readAppearanceHint,readAppearance,appearancePage} from './appearance-core.mjs';

export function claimAppearanceDocument(doc){
  // DOM ownership survives a replaced extension sandbox, including before <html> exists.
  const marker='NodeSeek Flow: appearance owner';
  if([...doc.childNodes].some(n=>n.nodeType===8&&n.data===marker))return false;
  const previous=doc.querySelector('#nsk-head .nav-menu > .flow-ut-nav[data-flow-user-tags]:not([data-flow-header-shell]),#nsk-head .nav-menu > .flow-lf-header[data-flow-list-filters]:not([data-flow-header-shell]),#nsk-right-panel-container > .flow-hot-ranking[data-flow-owned],#nsk-right-panel-container > .flow-recent-card[data-flow-owned],#nsk-right-panel-container .user-card .flow-attendance[data-flow-owned]');
  doc.append(doc.createComment(marker));
  return !previous;
}

// A following sibling marks a completed parser subtree.

export function appearanceParsed(node){
  if(!node)return false;
  if(node.ownerDocument.readyState!=='loading')return true;
  for(let n=node;n&&n!==node.ownerDocument.documentElement;n=n.parentNode)if(n.nextSibling)return true;
  return false;
}

export function paintAppearanceRoot(doc,settings,dark=false){
  const root=doc.documentElement;if(!root)return;
  const values=settings?{flowPreviewButtons:settings.topicPreviewEnabled===false?'hide':'show',flowReplyDock:settings.replyDockEnabled===false?'off':'on',flowBadgeSize:settings.badgeSize,flowTagStyle:settings.tagStyle??'default',flowReadTitleColor:settings.readTitleColor??'middle',flowLightPalette:settings.lightPalette??'white',flowDarkPalette:settings.darkPalette??'default',flowStyle:settings.theme==='system'?(dark?'dark':'light'):settings.theme,flowDensity:settings.density,flowReadingDensity:settings.readingDensity??'standard',flowSignatures:settings.showSignatures?'show':'hide',flowSignatureFont:settings.uniformSignatureFont===false?'original':'uniform',flowAds:settings.showAds?'show':'hide',flowReadingSize:settings.fontSize===16?'comfortable':'standard',flowPage:appearancePage(doc.location.pathname)}:{};
  for(const key of ['flowPreviewButtons','flowReplyDock','flowBadgeSize','flowTagStyle','flowReadTitleColor','flowLightPalette','flowDarkPalette','flowStyle','flowDensity','flowReadingDensity','flowSignatures','flowSignatureFont','flowAds','flowReadingSize','flowPage']){
    if(values[key]!=null){if(root.dataset[key]!==String(values[key]))root.dataset[key]=values[key];}
    else if(root.dataset[key]!==undefined)delete root.dataset[key];
  }
  if(settings){if(root.style.getPropertyValue('--flow-font')!==settings.fontSize+'px')root.style.setProperty('--flow-font',settings.fontSize+'px');}
  else root.style.removeProperty('--flow-font');
  const listPage=!!settings&&/^(?:\/$|\/categories\/)/.test(doc.location.pathname);
  if(root.hasAttribute('data-flow-list-page')!==listPage)root.toggleAttribute('data-flow-list-page',listPage);
  const separate=!!settings&&(!!doc.querySelector('#nsk-left-panel-container .category-list,#nsk-right-panel-container .category-list,.flow-categories')||(doc.readyState==='loading'&&/^(?:\/$|\/categories\/|\/post-\d+-\d+\/?$)/.test(doc.location.pathname)));
  if(root.hasAttribute('data-flow-separate-categories')!==separate)root.toggleAttribute('data-flow-separate-categories',separate);
}

// Mount disabled controls until their feature module authorizes them.

export function appearanceHeaderShells(doc,on=true){
  if(!on){for(const n of doc.querySelectorAll('[data-flow-header-shell]'))n.remove();return;}
  if(doc.defaultView!==doc.defaultView.top)return;
  const menu=doc.querySelector('#nsk-head .nav-menu');if(!appearanceParsed(menu))return;
  const specs=[['ut','nav','用户标签','M20 13 13 20a2 2 0 0 1-2.8 0L3 12.8V3h9.8l7.2 7.2a2 2 0 0 1 0 2.8Z M7.5 6.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2'],['lf','header','关键词','M4 5h16l-6 7v6l-4 2v-8Z']];
  for(const [prefix,kind,label,path] of specs){
    if(menu.querySelector('.flow-'+prefix+'-'+kind))continue;
    const nav=doc.createElement('li'),button=doc.createElement('button'),span=doc.createElement('span');
    nav.className='flow-'+prefix+'-'+kind;nav.dataset.flowOwned='';nav.dataset.flowHeaderShell=prefix;
    nav.setAttribute(prefix==='ut'?'data-flow-user-tags':'data-flow-list-filters','');
    button.type='button';button.className='flow-'+prefix+'-launcher';button.disabled=true;button.setAttribute('aria-label',label);button.setAttribute('aria-haspopup','dialog');button.dataset.flowTip=label+' · 正在加载';button.dataset.flowTipMaxWidth='900';
    const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg'),p=doc.createElementNS(svg.namespaceURI,'path');
    for(const [k,v]of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v);
    p.setAttribute('d',path);svg.append(p);span.textContent=label;button.append(svg,span);nav.append(button);menu.append(nav);
  }
}

// Runs in a small separate document_start script, before the main feature bundle.
// Unknown preferences never cause a guessed theme or a hidden document.
export function appearanceBootstrap(win,storage){
  const doc=win.document,media=win.matchMedia('(prefers-color-scheme: dark)');
  let settings=null,handed=false;
  try{settings=readAppearanceHint(win.localStorage);}catch{}
  const paint=()=>{if(handed)return;paintAppearanceRoot(doc,settings,media.matches);appearanceHeaderShells(doc,!!settings);};
  const observer=new win.MutationObserver(paint);observer.observe(doc,{childList:true,subtree:true});paint();
  const ready=readAppearance(storage).then(value=>{settings=value;paint();return {settings:value};},error=>{settings=null;paint();return {error};});
  return {get settings(){return settings;},ready,handoff(){handed=true;observer.disconnect();}};
}
