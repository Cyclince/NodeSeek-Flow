import {messageEditorTools} from './message-editor-tools.mjs';
import {MESSAGE_STICKERS,MESSAGE_STICKER_MAP,stickerMedia} from './message-stickers.mjs';
import {messageDrafts} from './message-drafts.mjs';
import {messageUnread} from './message-unread.mjs';
import {PLATFORM_STICKERS} from './platform-stickers-data.mjs';
import {UNICODE_EMOJI,unicodeEmojiGlyph,unicodeEmojiNavigation} from './unicode-emoji.mjs';
import {platformCodec,platformPlainMarkdown,platformStickerImage,decoratePlatformImages} from './platform-stickers.mjs';

// MAIN-world UI adapter: only the existing CodeMirror API and native toggle are used.
// Per-peer drafts stay in page memory; preview/stickers reuse the one native editor.
export function messageComposer(w){
 const d=w.document,drafts=messageDrafts(w),unread=messageUnread(w);let active=null,frame=0,destroyed=false;
 const visible=n=>n&&!n.hidden&&n.style.display!=='none';
 const ready=()=>d.documentElement.hasAttribute('data-flow-style')&&/^\/notification\/?$/.test(w.location.pathname)&&/^#\/message\?/.test(w.location.hash)&&new URLSearchParams(w.location.hash.split('?')[1]).get('mode')==='talk';
 const el=(tag,cls,text)=>{const n=d.createElement(tag);n.className=cls;if(text)n.textContent=text;return n;};
 function cleanup(){if(!active)return;const a=active;active=null;a.tools?.reset();a.cm?.off?.('change',a.onInput);a.root.removeEventListener('input',a.onInput);a.root.removeEventListener('change',a.onMode);d.removeEventListener('click',a.onOutside,true);a.root.removeAttribute('data-flow-compose-view');a.root.removeAttribute('data-flow-compose-plain');a.controls.forEach(n=>n.removeAttribute('data-flow-compose-markdown-control'));if(a.controls.length)a.footer.classList.remove('flow-compose-footer');a.nodes.forEach(n=>n.remove());}
 function schedule(){if(!frame&&!destroyed)frame=w.requestAnimationFrame(()=>{frame=0;sync();});}
 function sync(){
  drafts.sync();
  unread.sync();
  const roots=ready()?[...d.querySelectorAll('#nsk-frame .nsk-notification .message-input')]:[];
  const root=roots.length===1?roots[0]:null,route=w.location.hash;
  if(!root||root.closest('.flow-system-notifications,.flow-conversation-pending')){cleanup();return;}
  if(active&&(active.root!==root||active.route!==route))cleanup();
  if(active){active.onMode();return;}
  const plain=root.querySelector(':scope>textarea.input-area'),md=root.querySelector(':scope>div.input-area'),cm=md?.querySelector('.CodeMirror')?.CodeMirror;
  const footers=[...root.children].filter(n=>n.matches('div:not([data-flow-owned])')&&n.querySelector(':scope>button.btn'));
  const footer=footers.length===1?footers[0]:null;
  if(!plain||!md||!cm?.replaceSelection||!cm?.getValue||!footer?.querySelector('button.btn'))return;
  const tabs=el('div','flow-compose-tabs'),preview=el('div','flow-compose-preview post-content'),expressions=el('div','flow-compose-expressions'),picker=el('div','flow-compose-picker'),panel=el('div','flow-compose-stickers'),status=el('div','flow-compose-status');
  tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','私信编辑视图');preview.setAttribute('role','tabpanel');preview.setAttribute('aria-label','私信预览');preview.hidden=true;panel.hidden=true;status.setAttribute('role','status');
  const a=active={root,route,plain,md,cm,tabs,preview,expressions,panel,status,footer,controls:[],markdownRequested:false,nodes:[tabs,preview,picker,status],view:'content',category:null,parser:null,busy:false};
  // Keep native toggle and submit handlers in place; the composer defaults to Markdown.
  const toggle=[...footer.children].find(n=>n.matches('label,div')&&n.querySelector('input[type=checkbox]'));
  const toggleInput=toggle?.querySelector('input[type=checkbox]');
  if(toggle){
   a.controls=[...footer.children].filter(n=>n===toggle||(n.matches('span')&&n.textContent.trim()==='Markdown'));
   a.controls.forEach(n=>n.setAttribute('data-flow-compose-markdown-control',''));footer.classList.add('flow-compose-footer');
  }
  a.onOutside=event=>{
   if(panel.hidden||event.composedPath().some(n=>n===panel||n===expressions))return;
   panel.hidden=true;a.category=null;expressions.querySelectorAll('button').forEach(b=>b.setAttribute('aria-expanded','false'));
   // The first backdrop click dismisses stickers, leaving the conversation open.
   const dialog=root.closest('dialog');
   if(dialog&&event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom){event.preventDefault();event.stopPropagation();}}
  };
  d.addEventListener('click',a.onOutside,true);
  function valid(){return active===a&&root.isConnected&&w.location.hash===route&&ready();}
  function markdown(){return visible(md);}
  function render(){
   if(!valid()||a.view==='content')return;preview.replaceChildren();
   const value=markdown()?cm.getValue():plain.value;
   if(!value){preview.append(el('p','flow-compose-empty','暂无内容'));return;}
   if((!markdown()&&platformPlainMarkdown(value)===null)||typeof w.markdownit!=='function'){preview.append(el('div','flow-compose-plain-text',value));return;}
   try{
    if(!a.parser){a.parser=w.markdownit({html:false,breaks:true,linkify:true});a.parser.inline.ruler.before('emphasis','flow-sticker',(state,silent)=>{if(state.src[state.pos]!==':')return false;const match=/^:((?:ac|yct|xhj|emoji)\d+):/.exec(state.src.slice(state.pos));if(!match||!MESSAGE_STICKER_MAP.has(match[1]))return false;if(!silent){const token=state.push('flow_sticker','',0);token.content=match[1];}state.pos+=match[0].length;return true;});a.parser.renderer.rules.flow_sticker=(tokens,i)=>'<span data-flow-sticker="'+tokens[i].content+'"></span>';}
    const template=d.createElement('template');template.innerHTML=a.parser.render(markdown()?platformCodec.encode(value).markdown:platformPlainMarkdown(value));decoratePlatformImages(template.content);
    template.content.querySelectorAll('script,iframe,object,embed,form,input,button,style,link,meta,svg,math').forEach(n=>n.remove());
    template.content.querySelectorAll('*').forEach(n=>{for(const attr of [...n.attributes]){if(/^on/i.test(attr.name)||['style','srcdoc','srcset'].includes(attr.name)||(['href','src','xlink:href'].includes(attr.name)&&!safeURL(attr.value)))n.removeAttribute(attr.name);}if(n.tagName==='A'){n.target='_blank';n.rel='noopener noreferrer';}});
    template.content.querySelectorAll('[data-flow-sticker]').forEach(n=>{const media=stickerMedia(d,n.dataset.flowSticker);if(media)n.replaceWith(media);});
    preview.append(template.content);
   }catch{preview.append(el('div','flow-compose-plain-text',value));status.textContent='预览暂不可用，已显示原文。';}
  }
  function setView(view){
   if(view==='preview'&&a.view!=='preview'){
    const inputHeight=markdown()?(md.querySelector('.cm-wrapper')?.getBoundingClientRect().height||0)+(md.querySelector('.mde-toolbar')?.getBoundingClientRect().height||0)+(parseFloat(w.getComputedStyle(md).paddingTop)||0):plain.getBoundingClientRect().height;
    const pickerGap=parseFloat(w.getComputedStyle(picker).marginTop)||0;
    const send=footer.querySelector(':scope>button.btn'),sendStyle=send&&w.getComputedStyle(send);
    const retained=a.controls.length&&send?send.getBoundingClientRect().height+(parseFloat(sendStyle.marginTop)||0)+(parseFloat(sendStyle.marginBottom)||0):0;
    const released=Math.max(0,expressions.getBoundingClientRect().height+pickerGap-retained);
    if(inputHeight>0)preview.style.height='calc('+(inputHeight+released)+'px - var(--flow-compose-preview-spacing,0px))';
   }
   if(view!=='preview')preview.style.removeProperty('height');
   a.view=view;root.dataset.flowComposeView=view;preview.hidden=view==='content';tabs.querySelectorAll('button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.view===view)));render();if(view!=='preview')cm.refresh?.();}
  for(const [view,label] of [['content','内容'],['preview','预览'],['split','对照']]){const b=el('button','',label);b.type='button';b.dataset.view=view;b.setAttribute('role','tab');b.addEventListener('click',()=>setView(view));tabs.append(b);}
  tabs.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;const buttons=[...tabs.children],i=buttons.indexOf(event.target);if(i<0)return;event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?2:(i+(event.key==='ArrowLeft'?2:1))%3;buttons[next].click();buttons[next].focus();});
  async function insert(key,platform=false){
   if(!valid()||a.busy||!(platform?platformCodec.byCode.has(key):MESSAGE_STICKER_MAP.has(key)))return;a.busy=true;
   try{
    if(!markdown()){
     const toggle=footer.querySelector('input[type="checkbox"]'),selection=[plain.selectionStart,plain.selectionEnd];
     if(!toggle){status.textContent='未找到原站 Markdown 开关，请手动开启后插入。';return;}
     toggle.click();await new Promise(resolve=>w.requestAnimationFrame(resolve));
     if(!valid()||!markdown()){if(valid())status.textContent='请先开启 Markdown 后插入贴图。';return;}
     if(cm.posFromIndex&&cm.setSelection)cm.setSelection(cm.posFromIndex(selection[0]),cm.posFromIndex(selection[1]));
     status.textContent='已开启 Markdown，确保表情能正常显示。';
    }else status.textContent='';
    setView('content');cm.replaceSelection(platform?key:' :'+key+': ','end','+input');cm.focus();panel.hidden=true;a.category=null;expressions.querySelectorAll('button').forEach(b=>b.setAttribute('aria-expanded','false'));
   }catch{if(valid())status.textContent='表情暂未插入，请回到内容检查后重试。';}finally{a.busy=false;}
  }
  for(const group of MESSAGE_STICKERS){const b=el('button','',group.label);b.type='button';b.setAttribute('aria-expanded','false');b.addEventListener('click',()=>{
   const open=a.category!==group.group||panel.hidden;a.category=open?group.group:null;panel.hidden=!open;expressions.querySelectorAll('button').forEach(n=>n.setAttribute('aria-expanded',String(open&&n===b)));panel.replaceChildren();if(!open)return;
   if(!markdown())panel.append(el('p','flow-compose-hint','选择贴图将开启 Markdown，以便对方正常查看'));
   const grid=el('div','flow-compose-sticker-grid');for(const file of group.files){const key=group.group+file.split('.')[0],item=el('button','');item.type='button';item.setAttribute('aria-label','插入表情 '+key);item.append(stickerMedia(d,key,'',{picker:true}));item.addEventListener('click',()=>insert(key));grid.append(item);}panel.append(grid);
  });expressions.append(b);}
  function insertUnicode(item){
   if(!valid()||a.busy)return;
   setView('content');status.textContent='';
   if(markdown()){cm.replaceSelection(item.value,'end','+input');cm.focus();}
   else{
    plain.focus();const before=plain.value,start=plain.selectionStart,end=plain.selectionEnd;let emitted=false;
    const onInput=()=>{emitted=true;};plain.addEventListener('input',onInput,{once:true});
    let inserted=false;try{inserted=d.execCommand?.('insertText',false,item.value);}catch{}
    if(!inserted&&plain.value===before)plain.setRangeText(item.value,start,end,'end');
    plain.removeEventListener('input',onInput);if(!emitted)plain.dispatchEvent(new w.Event('input',{bubbles:true}));
   }
   panel.hidden=true;a.category=null;expressions.querySelectorAll('button').forEach(b=>b.setAttribute('aria-expanded','false'));
  }
  for(const group of [...PLATFORM_STICKERS,UNICODE_EMOJI]){const b=el('button','',group.name);b.type='button';b.setAttribute('aria-expanded','false');b.addEventListener('click',event=>{
   const open=a.category!==group.id||panel.hidden;a.category=open?group.id:null;panel.hidden=!open;expressions.querySelectorAll('button').forEach(n=>n.setAttribute('aria-expanded',String(open&&n===b)));panel.replaceChildren();if(!open)return;
   const grid=el('div','flow-compose-sticker-grid');for(const item of group.items){const button=el('button','');button.type='button';button.title=item.value?item.name+' '+item.value:item.shortcode;button.setAttribute('aria-label','插入 '+(item.value?item.name:item.shortcode));button.append(item.value?unicodeEmojiGlyph(d,item):platformStickerImage(d,item));button.addEventListener('click',()=>item.value?insertUnicode(item):insert(item.shortcode,true));grid.append(button);}panel.append(grid);
   if(group.type==='unicode'){unicodeEmojiNavigation(grid);if(event.detail===0)grid.firstElementChild?.focus({preventScroll:true});}
  });expressions.append(b);}
  // Keep CodeMirror/textarea selection when pointer-clicking owned controls.
  for(const n of [tabs,expressions,panel])n.addEventListener('mousedown',event=>{if(event.target.closest('button'))event.preventDefault();});
  panel.addEventListener('keydown',event=>{if(event.key==='Escape'){panel.hidden=true;expressions.querySelector('[aria-expanded="true"]')?.focus();expressions.querySelectorAll('button').forEach(b=>b.setAttribute('aria-expanded','false'));a.category=null;}});
  a.onInput=()=>{if(a.view!=='content')render();};a.onMode=()=>{if(!a.markdownRequested&&!markdown()&&toggleInput&&!toggleInput.checked&&!toggleInput.disabled){a.markdownRequested=true;toggleInput.click();}const plainMode=!markdown();if(root.dataset.flowComposePlain!==String(plainMode)){root.dataset.flowComposePlain=String(plainMode);a.onInput();}};
  root.prepend(tabs);md.after(preview);picker.append(expressions,panel);footer.before(picker,status);cm.on?.('change',a.onInput);root.addEventListener('input',a.onInput);root.addEventListener('change',a.onMode);setView('content');a.onMode();a.tools=messageEditorTools(root,cm,tabs);
 }
 const observer=new w.MutationObserver(records=>{if(records.some(r=>!r.target.closest?.('.flow-compose-preview,.flow-compose-stickers,.flow-compose-tabs,.flow-compose-expressions,.flow-compose-status,.CodeMirror')&&!(r.type==='attributes'&&r.attributeName?.startsWith('data-flow-compose'))))schedule();});
 observer.observe(d.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['data-flow-style','class','style','hidden']});w.addEventListener('hashchange',schedule);sync();
 return{sync,reset:cleanup,destroy(){destroyed=true;cleanup();drafts.destroy();unread.destroy();observer.disconnect();w.removeEventListener('hashchange',schedule);if(frame)w.cancelAnimationFrame(frame);}};
}
export function safeURL(value){return !/^\s*(?:javascript|vbscript|data|file):/i.test(value.replace(/[\u0000-\u0020]/g,''));}
