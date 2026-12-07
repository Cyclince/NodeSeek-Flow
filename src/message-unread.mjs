// Refresh unread counts after successful native list updates.

export function messageUnread(w){
 const d=w.document;let active=null,destroyed=false;
 const enabled=()=>!destroyed&&d.documentElement.hasAttribute('data-flow-style')&&/^\/notification\/?$/.test(w.location.pathname);
 function detach(){const a=active;active=null;a?.stop();}
 function sync(){
  if(!enabled()){detach();return;}
  const panel=d.querySelector('#nsk-frame .nsk-notification'),root=panel?.__vue__;
  const vm=root?.$children?.find(v=>v.$el?.parentElement===panel&&v.$route?.name==='message'&&Array.isArray(v.$data?.accountList)&&typeof v.$watch==='function'&&typeof v.$emit==='function'&&v.$listeners?.updateUnread);
  if(active&&(active.vm!==vm||active.account!==vm?.me?.member_id))detach();
  if(!vm||active||!Number.isSafeInteger(vm.me?.member_id)||vm.me.member_id<1)return;
  const a=active={vm,account:vm.me.member_id,stop:()=>{}};
  a.stop=vm.$watch('accountList',(next,previous)=>{
   if(active!==a||!enabled()||!panel.isConnected||vm._isDestroyed||vm.me?.member_id!==a.account||root.me!==vm.me||vm.$route?.name!=='message'||vm.$route.query?.mode!=='list'||!Array.isArray(next)||next===previous)return;
   // Use the server count rather than the capped conversation list.

   vm.$emit('updateUnread');
  });
 }
 return{sync,destroy(){destroyed=true;detach();}};
}
