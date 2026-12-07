// Keep unsent text in this document only, scoped to the native account and peer.
// The existing Vue inputText remains the sole value submitted by the native form.
export function messageDrafts(w){
 const d=w.document,drafts=new Map();let active=null,started=false;
 const id=value=>/^[1-9]\d*$/.test(String(value))&&Number.isSafeInteger(Number(value))?String(value):null;
 function key(vm){
  const route=vm.$route,account=id(vm.me?.member_id),peer=id(route?.query?.to);
  return account&&route?.name==='message'&&route.query.mode==='talk'&&peer&&peer!=='5230'?account+':'+peer:null;
 }
 function remember(a){if(a?.key&&typeof a.vm.inputText==='string')drafts.set(a.key,a.vm.inputText);}
 function editor(a,reset=false){
  const node=a.vm.$el.querySelector('.message-input .CodeMirror'),cm=node?.CodeMirror;
  if(!cm||cm!==a.vm.$refs?.cme?.codemirrorInstance||!cm.setValue||!cm.clearHistory)return;
  if(reset||a.cm!==cm){
   a.cm=cm;
   const changed=cm.getValue()!==a.vm.inputText;
   if(changed)cm.setValue(a.vm.inputText);
   // Undo must never restore text addressed to a different person.
   if(reset||changed)cm.clearHistory();
  }
 }
 function switchPeer(a){
  if(active!==a)return;
  const next=key(a.vm);if(next===a.key)return;
  remember(a);a.key=next;
  a.vm.inputText=next?drafts.get(next)||'':'';
  editor(a,true);
 }
 function detach(){if(!active)return;remember(active);active.stops.forEach(stop=>stop());active=null;}
 function sync(){
  if(!d.documentElement.hasAttribute('data-flow-style')||!/^\/notification\/?$/.test(w.location.pathname)){detach();return;}
  const panel=d.querySelector('#nsk-frame .nsk-notification');
  // The router owns inputText while the editor is unmounted.
  const vm=panel&&[...panel.children].map(n=>n.__vue__).find(v=>v?.$el?.parentElement===panel&&v.$route?.name==='message'&&typeof v.inputText==='string'&&typeof v.markdownMode==='boolean'&&typeof v.$watch==='function'&&v.$refs&&v.$data&&Object.hasOwn(v.$data,'inputText'));
  if(active?.vm!==vm)detach();
  if(!vm)return;
  if(!active){
   const a=active={vm,key:key(vm),cm:null,stops:[]};
   // Adopt a draft already present on the first mount; never discard user input on startup.
   if(!started&&a.key&&!drafts.has(a.key))remember(a);
   started=true;
   if(a.key)vm.inputText=drafts.get(a.key)||'';
   // Vue's synchronous watcher runs before the reused route component renders the next peer.
   a.stops.push(vm.$watch(()=>key(vm),()=>switchPeer(a),{sync:true}));
   a.stops.push(vm.$watch('inputText',()=>{if(active===a)remember(a);},{sync:true}));
  }
  switchPeer(active);editor(active);
 }
 return{sync,destroy(){detach();drafts.clear();}};
}
