// No key or upstream response bodies in content-script replies or logs.
const niSiteURL='https://www.nodeimage.com/';
let niOpening;
async function niFindSite(){
  const ping=tab=>chrome.tabs.sendMessage(tab.id,{type:'ni-site:ready'},{frameId:0}).then(r=>r?.ready===true).catch(()=>false);
  const tabs=await chrome.tabs.query({url:niSiteURL+'*'});
  for(const t of tabs)if(t.url===niSiteURL&&!t.incognito&&await ping(t))return t.id;
  const t=await chrome.tabs.create({url:niSiteURL,active:false});
  // Only readiness probes repeat; a file is handed over exactly once.
  for(let i=0;i<26;i++){await new Promise(r=>setTimeout(r,350));if(await ping(t))return t.id;}
  throw Error('site');
}
async function niSiteUpload({key,mime,bytes,valid}){
  niOpening??=niFindSite().finally(()=>{niOpening=null;});
  const tab=await niOpening;
  if(!await valid())throw Error('expired');
  // Keep the background active during authorization and upload.
  const keepAlive=typeof globalThis.browser?.runtime?.getBrowserInfo==='function'?setInterval(()=>{void chrome.storage.session.get([]).catch(()=>{});},15000):null;
  const deadline=keepAlive===null?null:setTimeout(()=>clearInterval(keepAlive),45000);
  let result;try{result=await chrome.tabs.sendMessage(tab,{type:'ni-site:file',key,mime,bytes},{frameId:0});}catch{throw Error('network');}
  finally{if(keepAlive!==null){clearInterval(keepAlive);clearTimeout(deadline);}}
  if(!result||result.error)throw Error(['timeout','file'].includes(result?.error)?result.error:'network');
  return result;
}

const niWorker=nodeImageWorker({credentials:nodeImageCredentialDB(indexedDB),session:chrome.storage.session,transport:niSiteUpload});
async function niDispatch(m,sender){
  const session=chrome.storage.session, local=chrome.storage.local,connectPage=chrome.runtime.getURL('nodeimage-connect.html');
  if(sender.url?.split('#')[0]===connectPage){
    const ticket=String(m.ticket||'');
    if(!/^[a-f0-9-]{36}$/.test(ticket))throw Error('expired');
    const k='flowNiTicket', record=(await session.get(k))[k];
    if(!record||record.ticket!==ticket||record.expires<Date.now()||sender.url!==connectPage+'#'+ticket||sender.tab?.incognito)throw Error('expired');
    if(m.type==='nodeimage:return'){
      if(!record.completed||record.helperTab!==sender.tab?.id||record.helperDocument!==sender.documentId)throw Error('expired');
    }else if(record.completed)throw Error('expired');
    const target={documentId:record.documentId}, confirm=await chrome.tabs.sendMessage(record.tabId,{type:'nodeimage:confirm',account:record.account,ticket},target).catch(()=>null);
    if(!confirm?.ok){console.warn('NodeSeek Flow: NodeImage editor confirmation failed',confirm?.reason||'unreachable');throw Error('expired');}
    if(m.type==='nodeimage:return'){
      // Focusing the editor can immediately hand off the Stay broker.
      await session.remove(k);
      const tab=await chrome.tabs.update(record.tabId,{active:true});
      try{if(Number.isInteger(tab?.windowId))await chrome.windows?.update?.(tab.windowId,{focused:true});}catch{}
      return {};
    }
    if(m.type==='nodeimage:manual')await niWorker.save(record.scope,m.key);
    else if(m.type==='nodeimage:auto')await niWorker.auto(record.scope);
    else throw Error('unknown');
    await session.set({[k]:{...record,completed:true,helperTab:sender.tab?.id,helperDocument:sender.documentId}});return {connected:true};
  }
  const scope=await userTagsScope(sender,chrome.runtime.id,m.account,confirmTagPreview);
  if(!scope||!sender.documentId)throw Error('sender');
  if((await local.get('flowNiExternalOnly')).flowNiExternalOnly===true)throw Error('external');
  if(m.type==='nodeimage:status')return {connected:!!await niWorker.read(scope)};
  if(m.type==='nodeimage:connect'){
    if(!/^[a-f0-9-]{36}$/.test(m.ticket))throw Error('expired');
    await session.set({flowNiTicket:{ticket:m.ticket,scope,account:m.account,tabId:sender.tab.id,documentId:sender.documentId,expires:Date.now()+600000}});
    await chrome.tabs.create({url:connectPage+'#'+m.ticket,openerTabId:sender.tab.id});return {};
  }
  if(m.type==='nodeimage:upload')return niWorker.upload(scope,sender.documentId,m,async()=>{
    const v=await chrome.tabs.sendMessage(sender.tab.id,{type:'nodeimage:confirm-upload',account:m.account,id:m.id},{documentId:sender.documentId}).catch(()=>null);return v?.ok===true;
  });
  throw Error('unknown');
}
