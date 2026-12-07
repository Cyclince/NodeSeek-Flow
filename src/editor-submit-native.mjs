import {editorSubmitShortcuts} from './editor-submit.mjs';

export function editorSubmitNative(win,options={}){
 const doc=win.document;
 const owned=()=>win===win.top||(()=>{try{return win.frameElement?.matches('iframe.flow-topic-frame[data-flow-preview-frame]')===true;}catch{return false;}})();
 const visible=node=>!!node?.isConnected&&!node.closest('[hidden],[inert],[aria-hidden="true"]')&&node.getClientRects().length>0&&win.getComputedStyle(node).visibility!=='hidden';
 const labels=new Set(['发布评论','发布帖子','编辑评论','编辑帖子']);
 function resolve(target,focused){
  const root=target?.closest?.('.md-editor,.message-input');
  if(!root||!visible(root)||root.closest('.flow-system-notifications,.flow-conversation-pending'))return null;
  const message=root.matches('.message-input'),path=win.location.pathname;
  if(message){
   const params=new URLSearchParams(win.location.hash.split('?')[1]||'');
   if(!/^\/notification\/?$/.test(path)||!root.closest('#nsk-frame .nsk-notification')||params.get('mode')!=='talk'||!/^\d+$/.test(params.get('to')||'')||params.get('to')==='5230'||root.dataset.flowComposeView==='preview')return null;
  }else if(!/^\/(?:post-\d+-\d+|new-discussion)\/?$/.test(path)||!root.closest('#editor'))return null;
  const account=String(win.__config__?.user?.member_id||'');if(!/^[1-9]\d*$/.test(account))return null;
  const surfaces=[...root.querySelectorAll(message?':scope>textarea.input-area,:scope>div.input-area .CodeMirror':'.CodeMirror')].filter(visible);
  if(surfaces.length!==1)return null;
  const input=surfaces[0],cm=input.CodeMirror;
  if(focused&&(!input.contains(target)||!input.contains(doc.activeElement)))return null;
  if(!cm&&input.tagName!=='TEXTAREA')return null;
  const buttons=(message?[...root.children].filter(node=>node.matches('div:not([data-flow-owned])')).flatMap(node=>[...node.querySelectorAll(':scope>button.btn')]):[...root.querySelectorAll('button.submit.btn')]).filter(button=>visible(button)&&button.closest('.md-editor,.message-input')===root&&(message?button.textContent.trim()==='发送':labels.has(button.textContent.trim())));
  if(buttons.length!==1)return null;
  const button=buttons[0],value=cm?.getValue?.()??input.value;
  const modal=[...doc.querySelectorAll('dialog[open],[aria-modal="true"],.msc-confirm')].some(node=>visible(node)&&!node.contains(root));
  const upload=input.matches('.flow-ni-plain-pending,.flow-ni-upload-pending')||!!root.querySelector('.flow-ni-message[data-state="uploading"],.flow-ni-inline-progress')||/正在上传|上传中|uploading/i.test(root.querySelector('#nodeimage-status')?.textContent||'');
  const blocked=modal||upload||input.disabled||input.readOnly||!!cm?.getOption?.('readOnly')||button.disabled||button.getAttribute('aria-disabled')==='true'||button.getAttribute('aria-busy')==='true'||button.classList.contains('wait-botton');
  return {root,button,blocked,hasContent:typeof value==='string'&&!!value.trim(),key:win.location.href+'|'+account+'|'+button.textContent.trim()};
 }
 return editorSubmitShortcuts(doc,{...options,resolve,enabled:()=>owned()&&doc.documentElement?.hasAttribute('data-flow-style')});
}
