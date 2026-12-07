const FLOW_HOSTS=new Set(['www.nodeseek.com','nodeseek.com','api.222556.xyz','api.nodeimage.com','www.nodeimage.com','nodequality.com','i.111666.best','111666.best']);
export function userscriptFetch(gm,{rules=()=>[]}={}){
 return async function request(value,options={}){
  const url=new URL(typeof value==='string'?value:value.url);
  if(url.protocol!=='https:'||url.port||url.username||url.password||!FLOW_HOSTS.has(url.hostname))throw Error('跨域请求来源不受支持');
  const method=(options.method||'GET').toUpperCase();
  if(!['GET','HEAD','POST'].includes(method)||method==='POST'&&(url.hostname!=='api.nodeimage.com'||!['/upload','/api/upload'].includes(url.pathname)))throw Error('跨域请求操作不受支持');
  const headers=Object.fromEntries(new Headers(options.headers).entries());
  for(const rule of rules())if(method==='GET'&&rule.condition?.urlFilter==='|'+url.href+'|')for(const h of rule.action?.requestHeaders||[])if(h.header==='referer'&&h.operation==='set')headers.Referer=h.value;
  return new Promise((resolve,reject)=>{
   if(options.signal?.aborted){reject(options.signal.reason||new DOMException('Aborted','AbortError'));return;}
   let handle,timer;
   const abort=()=>{handle?.abort();reject(options.signal?.reason||new DOMException('Aborted','AbortError'));};
   const done=fn=>value=>{clearTimeout(timer);options.signal?.removeEventListener('abort',abort);fn(value);};
   handle=gm.xmlHttpRequest({url:url.href,method,headers,data:options.body,responseType:'arraybuffer',anonymous:options.credentials!=='include',redirect:options.redirect||'follow',timeout:30000,
    onload:done(result=>{
     try{const final=new URL(result.finalUrl||url.href);if(!FLOW_HOSTS.has(final.hostname)||final.protocol!=='https:'||final.port||final.username||final.password||options.redirect==='error'&&final.href!==url.href)throw Error('不允许重定向');
      const responseHeaders=new Headers();for(const line of String(result.responseHeaders||'').split(/\r?\n/)){const at=line.indexOf(':');if(at>0)responseHeaders.append(line.slice(0,at).trim(),line.slice(at+1).trim());}
      const response=new Response(method==='HEAD'||[204,205,304].includes(result.status)?null:result.response,{status:result.status,statusText:result.statusText,headers:responseHeaders});Object.defineProperty(response,'url',{value:final.href});resolve(response);
     }catch(error){reject(error);}
    }),onerror:done(()=>reject(Error('网络请求失败'))),ontimeout:done(()=>reject(new DOMException('Timed out','TimeoutError'))),onabort:done(()=>reject(new DOMException('Aborted','AbortError')))});
   options.signal?.addEventListener('abort',abort,{once:true});
   timer=setTimeout(()=>{handle?.abort();done(reject)(new DOMException('Timed out','TimeoutError'));},30000);
  });
 };
}
