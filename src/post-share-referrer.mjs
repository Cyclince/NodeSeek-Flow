import {postShareImageURL} from './post-share-asset-url.mjs';

// Temporary rules only cover this extension's background GET for a validated image.
export function postShareReferrerAccess(extensionId,api) {
  const firstId=280001,lastId=280008,entries=new Map();
  let queue=Promise.resolve(),initialized=false;
  const serial=job=>{const result=queue.then(job);queue=result.catch(()=>{});return result;};
  return async function acquire(value,{signal}={}) {
    const url=postShareImageURL(value);
    if(!url)throw Error('此图片来源暂不支持导出');
    if(!api?.updateSessionRules||!api?.getSessionRules)throw Error('图片读取组件尚未更新，请重新加载插件后重试');
    let released=false;
    const release=()=>{
      if(released)return Promise.resolve();released=true;
      return serial(async()=>{
        const entry=entries.get(url);if(!entry)return;
        entry.count--;
        if(entry.count===0){await api.updateSessionRules({removeRuleIds:[entry.id]});entries.delete(url);}
      });
    };
    await serial(async()=>{
      if(!initialized){
        const stale=(await api.getSessionRules()).filter(rule=>rule.id>=firstId&&rule.id<=lastId).map(rule=>rule.id);
        if(stale.length)await api.updateSessionRules({removeRuleIds:stale});
        initialized=true;
      }
      if(signal?.aborted)throw Error('已取消生成');
      const existing=entries.get(url);
      if(existing){existing.count++;return;}
      const used=new Set([...entries.values()].map(entry=>entry.id));
      let id=firstId;while(used.has(id)&&id<=lastId)id++;
      if(id>lastId)throw Error('图片正在读取，请稍后重试');
      await api.updateSessionRules({addRules:[{
        id,priority:1,
        action:{type:'modifyHeaders',requestHeaders:[{header:'referer',operation:'set',value:'https://www.nodeseek.com/'}]},
        condition:{urlFilter:'|'+url+'|',isUrlFilterCaseSensitive:true,initiatorDomains:[extensionId],tabIds:[-1],requestMethods:['get'],resourceTypes:['xmlhttprequest']}
      }]});
      entries.set(url,{id,count:1});
    });
    if(signal?.aborted){await release();throw Error('已取消生成');}
    return release;
  };
}
