// Render or hide the existing native component; no business actions or requests.
export function profileCardNative(win){
  const doc=win.document,command='flow-profile-native-command',result='flow-profile-native-result';let owned=null,serial=0;
  const instance=()=>{const cards=doc.querySelectorAll('.hover-user-card');if(cards.length!==1)return null;const vm=cards[0].__vue__;return vm?.$el===cards[0]&&vm.isHoverCard===true&&['setData','show','hide','$nextTick'].every(k=>typeof vm[k]==='function')?vm:null;};
  const emit=(id,ok,account)=>doc.dispatchEvent(new win.CustomEvent(result,{detail:JSON.stringify({id,ok,account})}));
  // Read the already-loaded profile once. Only expose public badge fields of the route's user.
  const observations=new WeakMap();
  function profileSnapshot(event){
    const id=/^\/space\/([1-9]\d*)\/?$/.exec(win.location.pathname)?.[1];
    if(!id||!doc.documentElement.hasAttribute('data-flow-style'))return;
    const heading=doc.querySelector('.head-container h1.username');
    if(!heading||event.target!==heading)return;
    const profile=heading.closest('.nsk-container')?.__vue__?.$data?.user;
    if(String(profile?.member_id)!==id||!Number.isInteger(profile.rank)||profile.rank<0||profile.rank>6)return;
    const date=profile.created_at;
    const fields={member_id:Number(id),rank:profile.rank,created_at:typeof date==='number'||typeof date==='string'?date:null};
    const previous=observations.get(profile);
    const observedAt=previous?.rank===fields.rank&&previous?.created_at===fields.created_at?previous.observedAt:Date.now();
    observations.set(profile,{...fields,observedAt});
    heading.dispatchEvent(new win.CustomEvent('flow-public-profile-result',{detail:JSON.stringify({...fields,observedAt})}));
  }
  doc.addEventListener('flow-public-profile-read',profileSnapshot);
  function receive(event){let msg;try{if(typeof event.detail!=='string'||event.detail.length>14000)return;msg=JSON.parse(event.detail);if(typeof msg.id!=='string'||msg.id.length>80||msg.path!==win.location.pathname)return;
    if(msg.op==='account'){
      if(!doc.documentElement.hasAttribute('data-flow-style')){emit(msg.id,false);return;}
      const config=win.__config__,uid=config?.user?.member_id;
      const account=Number.isSafeInteger(uid)&&uid>0?String(uid):config&&Object.hasOwn(config,'user')&&!config.user?'guest':null;
      emit(msg.id,true,account);return;
    }
    if(msg.op==='hide'){serial++;owned?.hide();owned=null;emit(msg.id,true);return;}
    const vm=instance();if(!vm||!doc.documentElement.hasAttribute('data-flow-style')){emit(msg.id,false);return;}
    if(msg.op==='ready'){emit(msg.id,true);return;}
    if(msg.op!=='show'||!msg.user||!Number.isSafeInteger(msg.user.member_id)||msg.user.member_id<1||typeof msg.user.member_name!=='string')return;
    const user={};for(const k of ['member_id','member_name','bio','created_at_str','coin','stardust','nPost','nComment','fans','follows','followed'])if(Object.hasOwn(msg.user,k)&&['string','number','boolean'].includes(typeof msg.user[k]))user[k]=msg.user[k];
    const token=++serial;owned=vm;vm.setData(user);vm.show();vm.$nextTick(()=>{if(serial===token)emit(msg.id,true);});
  }catch{if(msg?.id)emit(msg.id,false);}}
  doc.addEventListener(command,receive);
  return {destroy(){serial++;owned?.hide();owned=null;doc.removeEventListener(command,receive);doc.removeEventListener('flow-public-profile-read',profileSnapshot);}};
}
