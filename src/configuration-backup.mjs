import {BACKUP_FILE_LIMIT} from './backup-limits.mjs';
import {CONFIGURATION_MODULES,configurationDefaults} from './configuration-registry.mjs';
import {configurationObject} from './configuration-rules.mjs';
import {checkedProductVersion} from './extension-version.mjs';
export const CONFIGURATION_FILE_LIMIT=BACKUP_FILE_LIMIT;
export function configurationFile(snapshot,now=new Date(),version){
 return {format:'nodeseek-flow-configuration',schemaVersion:1,exportedAt:now.toISOString(),productVersion:checkedProductVersion(version),modules:Object.fromEntries(CONFIGURATION_MODULES.map(m=>[m.id,{version:m.version,data:snapshot[m.key]}]))};
}
export function configurationDecode(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).byteLength>CONFIGURATION_FILE_LIMIT)throw Error('备份文件超过 64 MiB');
 let file;try{file=JSON.parse(text);}catch{throw Error('不是有效的 JSON 配置文件');}
 // Reject prototype-bearing properties anywhere, including nested custom rules.
 const inspect=(value,depth=0)=>{if(depth>16)throw Error('配置层级过深');if(value&&typeof value==='object')for(const [k,v]of Object.entries(value)){if(['__proto__','prototype','constructor'].includes(k))throw Error('配置包含不支持的字段');inspect(v,depth+1);}};inspect(file);
 configurationObject(file,['format','schemaVersion','exportedAt','productVersion','modules']);
 if(file.format!=='nodeseek-flow-configuration'||file.schemaVersion!==1)throw Error('配置版本不受支持，请使用兼容版本的 NodeSeek Flow');
 if(typeof file.exportedAt!=='string'||!Number.isFinite(Date.parse(file.exportedAt))||typeof file.productVersion!=='string')throw Error('配置文件信息无效');
 configurationObject(file.modules,CONFIGURATION_MODULES.map(m=>m.id));
 const target=configurationDefaults();
 for(const m of CONFIGURATION_MODULES){
  if(!Object.hasOwn(file.modules,m.id))continue;
  const record=configurationObject(file.modules[m.id],['version','data']);
  if(!Number.isInteger(record.version)||record.version<1||record.version>m.version||!Object.hasOwn(record,'data'))throw Error('配置模块版本不受支持，请使用兼容版本的 NodeSeek Flow');
  target[m.key]=m.parse(record.data);
 }
 return target;
}
