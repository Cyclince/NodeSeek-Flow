export function editorSubmitShortcuts(doc,{resolve,enabled=()=>true,trusted=event=>event.isTrusted,now=()=>Date.now()}){
 const win=doc.defaultView,states=new WeakMap();let held=false,composing=false,compositionEnd=-Infinity,dispatching=null,dead=false;
 const stop=event=>{event.preventDefault();event.stopImmediatePropagation();};
 function state(context){
  let value=states.get(context.root);
  if(!value||value.key!==context.key||value.button!==context.button){value={key:context.key,button:context.button,at:-Infinity};states.set(context.root,value);}
  return value;
 }
 function keydown(event){
  if(dead||!enabled()||!trusted(event)||event.defaultPrevented||event.key!=='Enter'||!event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
  if(composing||event.isComposing||event.keyCode===229||now()-compositionEnd<100)return;
  const context=resolve(event.target,true);if(!context)return;
  stop(event);
  const repeated=held||event.repeat;held=true;
  const value=state(context);
  if(repeated||context.blocked||!context.hasContent||now()-value.at<1000)return;
  value.at=now();dispatching=context.button;
  try{context.button.click();}finally{dispatching=null;}
 }
 function click(event){
  if(dead||!enabled()||event.defaultPrevented||!trusted(event)||dispatching)return;
  const context=resolve(event.target,false);
  if(!context||!context.button.contains(event.target))return;
  const value=state(context);
  if(context.blocked||now()-value.at<1000){stop(event);return;}
  value.at=now();
 }
 const keyup=event=>{if(event.key==='Enter')held=false;};
 const start=()=>{composing=true;};
 const end=()=>{composing=false;compositionEnd=now();};
 const blur=()=>{held=false;composing=false;};
 const pagehide=event=>{blur();if(!event.persisted)destroy();};
 const handlers=[['keydown',keydown],['keyup',keyup],['click',click],['compositionstart',start],['compositionend',end]];
 for(const [type,fn]of handlers)win.addEventListener(type,fn,true);
 win.addEventListener('blur',blur);win.addEventListener('pagehide',pagehide);
 function destroy(){dead=true;for(const [type,fn]of handlers)win.removeEventListener(type,fn,true);win.removeEventListener('blur',blur);win.removeEventListener('pagehide',pagehide);}
 return {destroy};
}
