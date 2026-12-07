export const ACCOUNT_CARD_CACHE_KEY='flowAccountCardCacheV1';
export const ACCOUNT_CARD_CACHE_TTL=5*60*1000;
export const ACCOUNT_CARD_LABELS=['等级','鸡腿','星辰','通知','主题帖','评论数','粉丝','收藏'];
export function accountCardRecord(raw){
  if(!raw||typeof raw.name!=='string'||!raw.name.trim()||raw.name.length>100)return null;
  if(!Array.isArray(raw.values)||raw.values.length!==8||raw.values.some((s,i)=>typeof s!=='string'||s.length>24||!(i===0?/^Lv\s*\d{1,3}$/i:/^\d[\d,.]*\+?$/).test(s)))return null;
  let avatar='';try{const u=new URL(raw.avatar);if(u.protocol==='https:'&&!u.username&&!u.password&&u.href.length<=2048)avatar=u.href;}catch{}
  if(!Array.isArray(raw.tools)||raw.tools.length>10||raw.tools.some(s=>typeof s!=='string'||s.length>60))return null;
  return {name:raw.name.trim(),avatar,values:[...raw.values],tools:[...raw.tools]};
}
export function accountCardScope(sender,extensionId){
  try{const u=new URL(sender.url);return sender.id===extensionId&&sender.frameId===0&&Number.isInteger(sender.tab?.id)&&!sender.tab.incognito&&/^https:\/\/(www\.)?nodeseek\.com$/.test(u.origin)?u.origin:null;}catch{return null;}
}
export function accountCardCache(storage,{now=Date.now}={}){
  let queue=Promise.resolve();
  return (origin,message)=>{
    const job=queue.then(async()=>{
      if(!/^https:\/\/(www\.)?nodeseek\.com$/.test(origin)||!(/^[1-9]\d{0,15}$/.test(message.uid)||message.uid==='guest'))throw Error('account_cache_scope');
      const time=now(),raw=(await storage.get(ACCOUNT_CARD_CACHE_KEY))?.[ACCOUNT_CARD_CACHE_KEY];
      const records=(Array.isArray(raw)?raw:[]).filter(r=>r&&Number.isFinite(r.at)&&r.at<=time&&time-r.at<ACCOUNT_CARD_CACHE_TTL&&accountCardRecord(r.card)).slice(-4);
      // Cache only the current account per origin.

      const previous=records.find(r=>r.origin===origin&&r.uid===message.uid);
      const kept=records.filter(r=>r.origin!==origin);
      if(message.uid!=='guest'){
        const card=message.type==='account-card:remember'?accountCardRecord(message.card):previous?.card;
        if(card)kept.push({origin,uid:message.uid,at:message.type==='account-card:remember'?time:previous.at,card});
      }
      await storage.set({[ACCOUNT_CARD_CACHE_KEY]:kept.slice(-4)});
      return message.type==='account-card:get'&&previous?{card:accountCardRecord(previous.card),expiresAt:previous.at+ACCOUNT_CARD_CACHE_TTL}:null;
    });queue=job.catch(()=>{});return job;
  };
}
