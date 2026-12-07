// Local browsing metadata.
export const RECENT_HISTORY_KEY='flowRecentHistoryV1';
export const RECENT_HISTORY_LIMIT=200;
export function recentPostId(href,origin){
 try{const u=new URL(href,origin),m=u.pathname.match(/^\/post-([1-9]\d*)-[1-9]\d*\/?$/);return u.origin===origin&&!u.username&&!u.password&&m&&Number.isSafeInteger(Number(m[1]))?m[1]:null;}catch{return null;}
}
export function recentAccountId(value){return value==='guest'||typeof value==='string'&&/^[1-9]\d{0,15}$/.test(value)&&Number.isSafeInteger(Number(value))?value:null;}
export function recentHistoryScope(sender,extensionId,account){
 if(sender?.id!==extensionId||sender.frameId!==0||!Number.isInteger(sender.tab?.id)||sender.tab.id<0||sender.tab.incognito||!recentAccountId(account))return null;
 try{const u=new URL(sender.url);return u.protocol==='https:'&&['www.nodeseek.com','nodeseek.com'].includes(u.hostname)&&!u.port&&!u.username&&!u.password?u.origin+'|'+account:null;}catch{return null;}
}
export function recentEntry(value,now=Date.now()){
 if(!value||typeof value.postId!=='string'||!/^[1-9]\d*$/.test(value.postId)||!Number.isSafeInteger(Number(value.postId))||typeof value.title!=='string'||!Number.isSafeInteger(value.visitedAt)||value.visitedAt<=0||value.visitedAt>now+60000)return null;
 const title=value.title.replace(/\s+/g,' ').trim();
 return title&&title.length<=1000?{postId:value.postId,title,visitedAt:Math.min(value.visitedAt,now)}:null;
}
export function recentEntries(values,now=Date.now()){
 const unique=new Map();
 for(const value of Array.isArray(values)?values:[]){const entry=recentEntry(value,now);if(entry&&(!unique.has(entry.postId)||unique.get(entry.postId).visitedAt<entry.visitedAt))unique.set(entry.postId,entry);}
 return [...unique.values()].sort((a,b)=>b.visitedAt-a.visitedAt||a.postId.localeCompare(b.postId)).slice(0,RECENT_HISTORY_LIMIT);
}
export function recentTime(timestamp,now=Date.now()){
 const d=new Date(timestamp),today=new Date(now),pad=n=>String(n).padStart(2,'0');
 const clock=pad(d.getHours())+':'+pad(d.getMinutes()),date=pad(d.getMonth()+1)+'-'+pad(d.getDate()),full=d.getFullYear()+'-'+date+' '+clock;
 const sameYear=d.getFullYear()===today.getFullYear(),sameDay=sameYear&&d.getMonth()===today.getMonth()&&d.getDate()===today.getDate();
 return {full,short:sameDay?clock:sameYear?date+' '+clock:full};
}
