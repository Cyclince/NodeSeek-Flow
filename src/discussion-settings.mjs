export const DISCUSSION_KEY='flowDiscussionSettingsV1';
export const DISCUSSION_DEFAULTS=Object.freeze({enabled:true,autoPagination:false,collapseLong:true,showMentions:false});
// Default missing network-pagination preferences to disabled.

export function discussionSettings(value){
  const s=[1,2].includes(value?.version)?value.settings:{};
  const result={...DISCUSSION_DEFAULTS};
  for(const k of Object.keys(result))if(typeof s?.[k]==='boolean'&&(value.version===2||k==='enabled'))result[k]=s[k];
  return result;
}
export function discussionPatch(value){
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('评论设置格式无效');
  for(const [key,v]of Object.entries(value))if(!Object.hasOwn(DISCUSSION_DEFAULTS,key)||typeof v!=='boolean')throw Error('评论设置无效');
  return {...value};
}
