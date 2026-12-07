import {RATE_URL,DEFAULTS_KEY,parseRates,defaultRatesRecord,nextDefault} from './value-calculator-rates.mjs';
export function valueRatesSender(sender,id){try{const u=new URL(sender.url);return sender.id===id&&Number.isInteger(sender.tab?.id)&&!sender.tab.incognito&&sender.frameId===0&&u.protocol==='https:'&&['www.nodeseek.com','nodeseek.com'].includes(u.host)&&(/^\/(?:new-discussion|post-\d+-\d+)\/?$/.test(u.pathname)||/^\/notification\/?$/.test(u.pathname)&&/^#\/message\?/.test(u.hash)&&new URLSearchParams(u.hash.split('?')[1]).get('mode')==='talk');}catch{return false;}}
export function valueRatesService({local,session,fetcher=fetch,now=Date.now}){
 const cacheKey='flowValueRatesCacheV1';let pending=null,queue=Promise.resolve(),failedUntil=0;
 async function get(){
  if(pending)return pending;
  pending=(async()=>{
   const cached=(await session.get(cacheKey).catch(()=>({})))[cacheKey];
   if(cached&&now()-cached.at>=0&&now()-cached.at<300000){try{return parseRates(cached.payload,now());}catch{}}
   if(now()<failedUntil)throw Error('汇率接口暂不可用');
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),7000);
   try{
    const response=await fetcher(RATE_URL,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
    if(!response.ok)throw Error('汇率接口暂不可用');
    const text=await response.text();if(text.length>131072)throw Error('汇率响应过大');const payload=JSON.parse(text),data=parseRates(payload,now());
    await session.set({[cacheKey]:{at:now(),payload}}).catch(()=>{});failedUntil=0;return data;
   }catch{failedUntil=now()+15000;await session.remove(cacheKey).catch(()=>{});throw Error('汇率获取失败，使用本地默认');}finally{clearTimeout(timer);}
  })().finally(()=>{pending=null;});return pending;
 }
 async function defaults(){return defaultRatesRecord((await local.get(DEFAULTS_KEY))[DEFAULTS_KEY]);}
 return {async dispatch(m){
  if(m.type==='value-rates:get')return get();
  if(m.type==='value-rates:defaults')return defaults();
  if(m.type==='value-rates:save-default'){
   const task=queue.then(async()=>{const next=nextDefault(await defaults(),m.code,m.value,new Date(now()).toISOString().slice(0,10));await local.set({[DEFAULTS_KEY]:{schema:1,rates:next}});return next;});queue=task.catch(()=>{});return task;
  }
  throw Error('不支持的汇率操作');
 }};
}
