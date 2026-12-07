// report links and exact official export validation; no network or storage.
export const NQ_JOB_KEY='flowNqJobsV1';
export const NQ_MAX_TEXT=1048576;
export function nqReportURL(value){
 if(typeof value!=='string')throw Error('请输入 NQ 报告链接。');
 let url;try{url=new URL(value.trim());}catch{throw Error('请输入完整的 NQ 报告链接。');}
 if(url.origin!=='https://nodequality.com'||url.username||url.password||url.search||url.hash||!/^\/r\/[A-Za-z0-9]{32}\/?$/.test(url.pathname))throw Error('请使用 https://nodequality.com/r/ 开头的报告链接。');
 return url.origin+url.pathname.replace(/\/$/,'');
}
export function nqOfficialText(text,url){
 if(typeof text!=='string'||text.length>NQ_MAX_TEXT||new TextEncoder().encode(text).length>NQ_MAX_TEXT)return false;
 let normalized;try{normalized=nqReportURL(url);}catch{return false;}
 // Keep the original bytes; only normalize a validation copy, as CM5 does on insertion.
 const check=text.replace(/\r\n?/g,'\n');
 return check.startsWith(':::: tabs\n')&&check.endsWith(`[NodeQuality链接](${normalized})\n`)
  &&(check.match(/^::: tab-item /gm)||[]).length===4&&(check.match(/^```ansi$/gm)||[]).length===2
  &&(check.match(/^!\[image\]\(https:\/\/[^\s<>]+\)$/gm)||[]).length===2;
}
export function nqJobId(value){return typeof value==='string'&&/^[a-z0-9-]{36}$/.test(value);}
// Read only actual image blocks outside ANSI fences; never alter the export.
export function nqOfficialImages(text){
 const images=[];let section='',fenced=false;
 for(const line of text.replace(/\r\n?/g,'\n').split('\n')){
  if(line.startsWith('```')){fenced=!fenced;continue;}if(fenced)continue;
  if(line.startsWith('::: tab-item ')){section=line.endsWith('网络质量')?'网络质量':line.endsWith('回程路由')?'回程路由':'';continue;}
  if(line===':::'){section='';continue;}
  const match=section&&line.match(/^!\[image\]\((https:\/\/[^\s<>]+)\)$/);if(match)images.push({section,url:match[1]});
 }
 return images.slice(0,2);
}
