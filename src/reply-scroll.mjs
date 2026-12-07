// Keep the selected comment and its inline editor together, using only this window's scroll.
export function inlineReplyPosition(win,row,editor,preferredTop,headerBottom=0){
  const r=row.getBoundingClientRect(),end=editor.getBoundingClientRect().bottom;
  const viewport=win.visualViewport,offset=viewport?.offsetTop||0;
  const top=Math.max(headerBottom,offset)+12,bottom=offset+(viewport?.height||win.innerHeight)-12;
  // If both cannot fit, keep the start of the comment visible.
  const target=Math.max(top,Math.min(preferredTop,bottom-Math.max(0,end-r.top)));
  return {left:win.scrollX,top:Math.max(0,win.scrollY+r.top-target)};
}

// Preserve scroll room at the editor's home while the single editor is fixed.
export function replyDockSpace(doc,host,anchor){
  const win=doc.defaultView,style=win.getComputedStyle(host);
  const homeHeight=(host.getBoundingClientRect().height||0)+(parseFloat(style.marginTop)||0)+(parseFloat(style.marginBottom)||0);
  const space=doc.createElement('div');
  space.className='flow-reply-dock-space';space.dataset.flowOwned='';space.setAttribute('aria-hidden','true');
  space.style.cssText='display:block;box-sizing:border-box;margin:0;padding:0;border:0;pointer-events:none;overflow-anchor:none;';
  let floating=false;
  function update(){
    if(!floating||!host.isConnected||!anchor.isConnected)return;
    const height=Math.ceil(Math.max(homeHeight,(host.getBoundingClientRect().height||0)+24))+'px';
    if(space.style.height!==height)space.style.height=height;
    if(space.parentNode!==anchor.parentNode)anchor.after(space);
  }
  const observer=win.ResizeObserver?new win.ResizeObserver(update):null;
  return {
    sync(value){
      if(value!==floating){floating=value;if(floating)observer?.observe(host);else{observer?.disconnect();space.remove();}}
      update();
    },
    remove(){floating=false;observer?.disconnect();space.remove();}
  };
}
