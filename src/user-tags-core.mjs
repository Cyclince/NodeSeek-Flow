// Account-scoped private labels.
export const USER_TAGS_KEY='flowUserTagsV1';
export const USER_TAGS_MAX_USERS=5000;
export function tagUserId(value){return typeof value==='string'&&/^[1-9]\d{0,15}$/.test(value)&&Number.isSafeInteger(Number(value))?value:null;}
export async function userTagsScope(sender,extensionId,account,confirmPreview){
 if(sender?.id!==extensionId||!tagUserId(account)||!Number.isInteger(sender.frameId)||sender.frameId<0||!Number.isInteger(sender.tab?.id)||sender.tab.id<0||sender.tab.incognito)return null;
 const site=value=>{try{const u=new URL(value);return u.protocol==='https:'&&['www.nodeseek.com','nodeseek.com'].includes(u.hostname)&&!u.port&&!u.username&&!u.password?u:null;}catch{return null;}};
 const u=site(sender.url);if(!u||sender.origin&&sender.origin!==u.origin)return null;
 if (sender.frameId !== 0) {
   if (!/^\/post-[1-9]\d*-[1-9]\d*\/?$/.test(u.pathname)) return null;
   if (sender.tab.url != null && site(sender.tab.url)?.origin !== u.origin) return null;
   // Verify preview ownership through the top-frame controller.

   try {
     if (await confirmPreview?.(sender.tab.id, u.href, account) !== true) return null;
   } catch {
     return null;
   }
 }
 return u.origin+'|'+account;
}
export function tagValues(values){
 if(!Array.isArray(values)||values.length>5)throw Error('tags_limit');
 const tags=values.map(v=>{if(typeof v!=='string')throw Error('tags_value');const t=v.trim();if(!t||[...t].length>24||/[\u0000-\u001f\u007f]/.test(t))throw Error('tags_value');return t;});
 if(new Set(tags).size!==tags.length)throw Error('tags_duplicate');return tags;
}
export function tagAvatar(value){
 try{const u=new URL(value);return u.protocol==='https:'&&['www.nodeseek.com','nodeseek.com'].includes(u.hostname)&&!u.port&&!u.username&&!u.password&&u.href.length<=1024?(u.origin+u.pathname):'';}catch{return '';}
}
export function tagPerson(value){
 if(!tagUserId(value?.uid)||typeof value.name!=='string')throw Error('tags_user');
 const name=value.name.trim();if(!name||name.length>100||/[\u0000-\u001f\u007f]/.test(name))throw Error('tags_user');
 return {uid:value.uid,name,avatar:tagAvatar(value.avatar)};
}
export function tagStoredEntry(value,maxRevision=Number.MAX_SAFE_INTEGER){
 if(!tagUserId(value?.uid)||!Number.isSafeInteger(value.revision)||value.revision<1||value.revision>maxRevision||!Number.isSafeInteger(value.updatedAt)||value.updatedAt<1)throw Error('tags_data');
 const tags=tagValues(value.tags);return {...value,...(tags.length?tagPerson(value):{uid:value.uid,name:'',avatar:''}),tags,revision:value.revision,updatedAt:value.updatedAt};
}
