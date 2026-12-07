// the native account list only. No persistent or local filtering rules.
export function nativeBlockMembers(value){
  if(value?.success===false||!Array.isArray(value?.data)||value.data.length>5000)throw Error('屏蔽名单读取失败');
  const ids=new Set();for(const row of value.data){const raw=row?.block_member_id,id=typeof raw==='number'?raw:typeof raw==='string'&&/^[1-9]\d*$/.test(raw)?Number(raw):0;if(!Number.isSafeInteger(id)||id<1)throw Error('屏蔽名单格式异常');ids.add(String(id));}return ids;
}
export function nativeBlockList(win,{account,fetcher=win.fetch?.bind(win),now=Date.now,ttl=60000,timeout=10000}={}){
  let owner='',generation=0,cache=null,readWork=null,writeWork=null,stopped=false,disposed=false;const controllers=new Set();
  const changed=()=>{const current=account();if(current!==owner){generation++;owner=current;cache=null;readWork=null;writeWork=null;stopped=false;for(const c of controllers)c.abort();controllers.clear();}return current;};
  function guard(token){if(disposed||changed()==='guest'||generation!==token)throw Error('账号已变化，请重新打开资料卡');if(stopped)throw Error('原站暂时无法访问，请刷新页面后重试');}
  async function request(path,token,body){
    guard(token);if(!fetcher)throw Error('当前无法连接原站');const c=new win.AbortController();controllers.add(c);const timer=win.setTimeout(()=>c.abort(),timeout);
    try{const r=await fetcher(new URL(path,win.location.origin).href,{method:body?'POST':'GET',credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',headers:{Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:c.signal});
      guard(token);if([401,403,429].includes(r.status)){stopped=true;throw Error('原站暂时无法访问，请刷新页面后重试');}
      if(!r.ok||!/\bapplication\/json\b/i.test(r.headers.get('content-type')||'')||Number(r.headers.get('content-length'))>524288)throw Error('原站响应异常');
      let text='';if(r.body?.getReader){const reader=r.body.getReader(),decoder=new TextDecoder();let bytes=0;for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;if(bytes>524288){await reader.cancel();throw Error('原站响应过大');}text+=decoder.decode(part.value,{stream:true});}text+=decoder.decode();}else{text=await r.text();if(new TextEncoder().encode(text).length>524288)throw Error('原站响应过大');}
      guard(token);return JSON.parse(text);
    }finally{win.clearTimeout(timer);controllers.delete(c);}
  }
  function list(force=false){
    const token=(changed(),generation);try{guard(token);}catch(e){return Promise.reject(e);}
    if(readWork)return readWork;if(!force&&cache&&now()-cache.at<ttl)return Promise.resolve(new Set(cache.ids));
    const work=request('/api/block-list/list',token).then(value=>{const ids=nativeBlockMembers(value);guard(token);cache={ids,at:now()};return new Set(ids);});readWork=work;
    work.finally(()=>{if(readWork===work)readWork=null;}).catch(()=>{});return work;
  }
  async function read(id,{force=false}={}){changed();const token=generation;if(writeWork){await writeWork.catch(()=>{});guard(token);force=true;}return (await list(force)).has(String(id));}
  function change(id,desired){
    const token=(changed(),generation),uid=String(id);try{guard(token);if(!/^[1-9]\d*$/.test(uid)||!Number.isSafeInteger(Number(uid))||uid===owner||typeof desired!=='boolean')throw Error('无法操作此用户');if(writeWork)throw Error('正在更新屏蔽名单，请稍候');}catch(e){return Promise.reject(e);}
    const work=(async()=>{let sent=false;try{
      // A pending open-card read is not sufficient for a write precondition.
      if(readWork)await readWork;const before=await list(true);guard(token);if(before.has(uid)===desired)return {blocked:desired,changed:false};
      const value=await request('/api/account/getInfo/'+uid,token),user=value?.detail;
      if(value?.success!==true||String(user?.member_id)!==uid||!Number.isSafeInteger(user?.member_id)||typeof user?.member_name!=='string'||!user.member_name.trim()||user.member_name.length>100)throw Error('无法确认用户身份，请重新打开资料卡');
      guard(token);sent=true;cache=null;
      const result=await request('/api/block-list/'+(desired?'add':'del'),token,desired?{block_member_name:user.member_name}:{block_member_id:Number(uid)});
      if(result?.success!==true){sent=false;throw Error(typeof result?.message==='string'?result.message.slice(0,160):'原站未完成操作');}
      const after=await list(true);guard(token);if(after.has(uid)!==desired)throw Error('名单状态尚未确认');
      return {blocked:desired,changed:true};
    }catch(e){if(generation===token)cache=null;if(sent){const error=Error('操作结果尚未确认，请重新读取名单');error.uncertain=true;throw error;}throw e;}})();
    writeWork=work;work.finally(()=>{if(writeWork===work)writeWork=null;}).catch(()=>{});return work;
  }
  return {read,change,sync:changed,isStopped(){return stopped;},isBusy(){changed();return !!writeWork;},invalidate(){cache=null;},destroy(){disposed=true;generation++;for(const c of controllers)c.abort();controllers.clear();cache=null;}};
}
