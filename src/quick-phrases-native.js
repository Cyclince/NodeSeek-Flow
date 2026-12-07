// page-world bridge has no storage/network access. Only a bound native CM5 range is edited.
(() => {
 const ranges=new WeakMap();
 document.addEventListener('flow-phrase-range',event=>{
  const node=event.target,cm=node?.matches?.('.md-editor .CodeMirror,.message-input .CodeMirror')&&node.CodeMirror;
  if(!node?.isConnected||!document.documentElement.hasAttribute('data-flow-style')||!cm?.getCursor||!cm?.changeGeneration||!cm?.isClean||!cm?.replaceRange||cm.getOption?.('readOnly'))return;
  let message;try{message=JSON.parse(event.detail);}catch{return;}
  if(typeof message?.id!=='string'||!/^[a-z0-9-]{36}$/.test(message.id))return;
  if(message.op==='remember'){
   ranges.set(node,{id:message.id,generation:cm.changeGeneration(true),from:cm.getCursor('from'),to:cm.getCursor('to'),href:location.href});event.preventDefault();return;
  }
  if(message.op==='forget'){ranges.delete(node);return;}
  const old=ranges.get(node);
  if(message.op!=='insert'||old?.id!==message.id||old.href!==location.href||!cm.isClean(old.generation)||typeof message.text!=='string'||!message.text.trim()||message.text.length>10000||!node.getClientRects().length)return;
  // Origin without '+' creates its own undo step; never merge into surrounding typing.
  cm.replaceRange(message.text,old.from,old.to,'flow-phrase');ranges.delete(node);cm.focus();event.preventDefault();
 });
})();
