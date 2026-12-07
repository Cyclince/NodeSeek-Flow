import {RELEASE_NOTES} from './release-notes.mjs';
import {extensionVersion,checkedProductVersion} from './extension-version.mjs';
import {UPDATE_NOTICE_KEY,checkedNoticeState,checkedReleaseNotes,noticeSnapshot,compareReleaseVersions} from './update-notice-core.mjs';
export function updateNoticeSender(sender,api){
 if(sender?.id!==api.runtime.id||sender.frameId&&sender.frameId!==0||sender.tab?.incognito)return false;
 try{const u=new URL(sender.url),base=new URL(api.runtime.getURL(''));
  return u.protocol===base.protocol&&u.host===base.host&&!u.search&&['/popup.html','/options.html'].includes(u.pathname)&&(!sender.origin||sender.origin===base.protocol+'//'+base.host);
 }catch{return false;}
}
export function updateNoticeService(api,{releases=RELEASE_NOTES}={}){
 const catalog=checkedReleaseNotes(releases),version=extensionVersion(api.runtime);
 let tail=Promise.resolve(),pendingInstall=null;
 const run=task=>{const next=tail.then(task);tail=next.catch(()=>{});return next;};
 const read=async()=>{const data=await api.storage.local.get(UPDATE_NOTICE_KEY);return Object.hasOwn(data,UPDATE_NOTICE_KEY)?checkedNoticeState(data[UPDATE_NOTICE_KEY]):null;};
 const snapshot=state=>noticeSnapshot(catalog,version,state);
 async function icon(state){
  const unread=snapshot(state).unread.length>0;
  const path=Object.fromEntries([16,32,48,128].map(size=>[size,`icon-${size}${unread?'-update':''}.png`]));
  await api.action.setIcon({path});
 }
 async function installed(details){
  const state=await read();
  if(state){await icon(state);return;}
  if(!['install','update'].includes(details?.reason))return;
  let baselineVersion=version;
  if(details.reason==='update'){
   checkedProductVersion(details.previousVersion);
   if(compareReleaseVersions(details.previousVersion,version)<0)baselineVersion=details.previousVersion;
  }
  const next={schemaVersion:1,baselineVersion,readVersions:[]};
  await api.storage.local.set({[UPDATE_NOTICE_KEY]:next});await icon(next);
 }
 async function dispatch(message){
  if(pendingInstall){await installed(pendingInstall);pendingInstall=null;}
  const state=await read();
  if(message.type==='update-notice:get')return snapshot(state);
  if(message.type!=='update-notice:read'||!Array.isArray(message.versions))throw Error('更新提醒操作无效');
  const unread=snapshot(state).unread;
  const marked=message.versions.filter(v=>unread.includes(v));
  if(state&&marked.length){
   const next={...state,readVersions:[...new Set([...state.readVersions,...marked])]};
   await api.storage.local.set({[UPDATE_NOTICE_KEY]:next});await icon(next);return snapshot(next);
  }
  return snapshot(state);
 }
 return {installed:details=>run(async()=>{pendingInstall=details;await installed(details);pendingInstall=null;}),dispatch:message=>run(()=>dispatch(message)),restoreIcon:()=>run(async()=>{if(pendingInstall){await installed(pendingInstall);pendingInstall=null;}else await icon(await read());})};
}
