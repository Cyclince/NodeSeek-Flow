import {settingsPageSender} from './appearance-core.mjs';
export const ATTENDANCE_SETTINGS_KEY='flowAttendanceSettingsV1';
export const ATTENDANCE_ATTEMPTS_KEY='flowAttendanceAttemptsV1';
export const ATTENDANCE_RETRY_MS=300000;
export function attendanceSettings(value){
  return {version:1,mode:value?.version===1&&['off','fixed','random'].includes(value.mode)?value.mode:'off'};
}
export function attendanceSettingsSender(sender,id){
  try{const u=new URL(sender.url);return sender.id===id&&(settingsPageSender(sender,id)||
    (sender.frameId===0&&Number.isInteger(sender.tab?.id)&&/^https:\/\/(www\.)?nodeseek\.com$/.test(u.origin)));}catch{return false;}
}
// Persist attempt receipts to prevent duplicate submissions.

export function attendanceAutomaticStore(storage,{token=()=>crypto.randomUUID()}={}){
  let queue=Promise.resolve();
  return (scope,owner,message)=>{
    const job=queue.then(async()=>{
      const saved=await storage.get([ATTENDANCE_SETTINGS_KEY,ATTENDANCE_ATTEMPTS_KEY]);
      const settings=attendanceSettings(saved[ATTENDANCE_SETTINGS_KEY]);
      if(message.type==='attendance:settings-get')return {settings};
      if(message.type==='attendance:settings-set'){
        if(!['off','fixed','random'].includes(message.mode))throw Error('签到方式无效');
        const next={version:1,mode:message.mode};await storage.set({[ATTENDANCE_SETTINGS_KEY]:next});return {settings:next};
      }
      const raw=saved[ATTENDANCE_ATTEMPTS_KEY];
      if(raw!==undefined&&(!raw||raw.version!==1||!Array.isArray(raw.entries)||raw.entries.length>64))throw Error('签到记录不可用，请手动签到');
      const entries=new Map(raw?.entries||[]),prior=entries.get(scope);
      if(prior&&(!Number.isSafeInteger(prior.day)||!Number.isInteger(prior.count)||prior.count<0||!Number.isFinite(prior.at)||!['pending','signed','failed','uncertain','blocked'].includes(prior.phase)))throw Error('签到记录不可用，请手动签到');
      if(message.type==='attendance:attempt-start'){
        const server=message.server;
        if(!Number.isFinite(server)||server<946684800000||server>8640000000000000)throw Error('签到日期未确认');
        const day=Math.floor((server+28800000)/86400000);
        if(message.automatic){
          if(settings.mode==='off'||settings.mode!==message.mode)return {allowed:false};
          if(prior?.day>day)return {allowed:false};
          if(prior?.day===day){
            if(prior.phase!=='failed'||prior.count>=2)return {allowed:false};
            const retryAfter=prior.at+ATTENDANCE_RETRY_MS-server;
            if(retryAfter>0)return {allowed:false,retryAfter};
          }
        }
        // Retain today's guard when pruning older receipts.

        for(const [key,value]of entries)if(Number.isSafeInteger(value?.day)&&value.day<day-1)entries.delete(key);
        if(!entries.has(scope)&&entries.size>=64)throw Error('签到记录已满，请手动签到');
        const id=token(),count=(prior?.day===day?prior.count:0)+1;
        entries.set(scope,{day,at:server,count,phase:'pending',token:id,owner});
        await storage.set({[ATTENDANCE_ATTEMPTS_KEY]:{version:1,entries:[...entries]}});return {allowed:true,token:id};
      }
      if(message.type==='attendance:attempt-finish'&&prior?.token===message.token&&prior.owner===owner){
        if(!['signed','failed','uncertain','blocked','cancelled'].includes(message.outcome))throw Error('签到结果无效');
        if(message.outcome==='cancelled'){
          // No POST was sent; preserve previous failure count and its cooldown.
          entries.set(scope,{...prior,count:Math.max(0,prior.count-1),phase:'failed',at:prior.at-ATTENDANCE_RETRY_MS});
        }else entries.set(scope,{...prior,phase:message.outcome});
        await storage.set({[ATTENDANCE_ATTEMPTS_KEY]:{version:1,entries:[...entries]}});
        return {retryAfter:message.outcome==='failed'&&prior.count<2?ATTENDANCE_RETRY_MS:0};
      }
      return {};
    });queue=job.catch(()=>{});return job;
  };
}
