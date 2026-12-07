import {RE2JS as FlowListRE2} from 're2js';
// Local title rules and manually blocked post IDs.
export const LIST_FILTERS_KEY='flowListFiltersV1';
export const LIST_FILTERS_LIMITS=Object.freeze({posts:5000,rules:200,expression:512});
export const lfUid=v=>typeof v==='string'&&/^[1-9]\d{0,15}$/.test(v)&&Number.isSafeInteger(Number(v));
export const lfExpired=(r,now=Date.now())=>r.expiresAt!==null&&r.expiresAt<=now;
export function lfPostId(href,base){try{const u=new URL(href,base),b=new URL(base),m=u.pathname.match(/^\/post-([1-9]\d*)-[1-9]\d*\/?$/);return u.origin===b.origin&&!u.username&&!u.password&&m&&lfUid(m[1])?m[1]:null;}catch{return null;}}
export function lfListPath(url){try{const u=new URL(url);return !u.searchParams.has('q')&&!u.searchParams.has('keyword')&&/^\/(?:page(?:\/|-)?\d+\/?|categories\/[a-z0-9-]+(?:\/\d+)?\/?)?$/.test(u.pathname);}catch{return false;}}
export async function listFiltersScope(sender,extensionId,account,confirmAccount,confirmPreview){
 if(sender?.id!==extensionId||!(lfUid(account)||account==='guest')||!Number.isInteger(sender.frameId)||sender.frameId<0||!Number.isInteger(sender.tab?.id)||sender.tab.id<0||sender.tab.incognito)return null;
 try{const u=new URL(sender.url);if(u.protocol!=='https:'||!['nodeseek.com','www.nodeseek.com'].includes(u.host)||u.username||u.password||sender.origin&&sender.origin!==u.origin)return null;
  if(sender.frameId!==0&&(!lfPostId(u.href,u.origin)||!await confirmPreview?.(sender.tab.id,u.href,account)))return null;
  if(await confirmAccount?.(sender,account)!==true)return null;return u.origin+'|'+account;
 }catch{return null;}
}
export function lfParse(input,caseSensitive=false){
 if(typeof input!=='string'||typeof caseSensitive!=='boolean')throw Error('filters_expression');
 const text=input.trim();if(/[\u0000-\u001f\u007f]/.test(text))throw Error('filters_expression');if(!text)throw Error('filters_empty');
 let value=text,kind='plain';
 if(text.startsWith('/')){let closing=-1,escaped=false;for(let i=1;i<text.length;i++){if(!escaped&&text[i]==='/')closing=i;escaped=!escaped&&text[i]==='\\';}
  if(closing<0||closing!==text.length-1||closing===1)throw Error('filters_regex_delimiters');value=text.slice(1,-1);kind='regex';
 }
 if(value.length>LIST_FILTERS_LIMITS.expression)throw Error('filters_length');
 const rule={kind,value,caseSensitive};lfCompile(rule);return rule;
}
export function lfCompile(rule){
 if(rule.kind==='plain'){const needle=rule.caseSensitive?rule.value:rule.value.toLowerCase();return title=>(rule.caseSensitive?String(title):String(title).toLowerCase()).includes(needle);}
 if(rule.kind!=='regex'||/\(\?[imsU-]/.test(rule.value))throw Error('filters_regex');
 try{const re=FlowListRE2.compile(rule.value,rule.caseSensitive?0:FlowListRE2.CASE_INSENSITIVE);return title=>re.matcher(String(title)).find();}catch{throw Error('filters_regex');}
}
export function lfMatchers(rules,now=Date.now()){return rules.filter(r=>!lfExpired(r,now)).map(r=>({...r,test:lfCompile(r)}));}
export function lfReasons(title,matchers,now=Date.now()){return matchers.filter(r=>!lfExpired(r,now)&&r.test(title)).map(r=>(r.kind==='regex'?'正则':'关键词')+'「'+r.value+'」');}
export function lfDeadline(duration,hours,previous,now=Date.now()){
 if(duration==='keep'&&previous&&!lfExpired(previous,now))return previous.expiresAt;
 if(duration==='forever')return null;
 const n=duration==='12'?12:duration==='custom'?Number(hours):NaN;
 if(!Number.isInteger(n)||n<1||n>8760)throw Error('filters_duration');return now+n*3600000;
}
export function lfSameRule(a,b){return a.kind===b.kind&&a.caseSensitive===b.caseSensitive&&(a.kind==='plain'&&!a.caseSensitive?a.value.toLowerCase()===b.value.toLowerCase():a.value===b.value);}
