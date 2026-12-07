import {BACKUP_PERSONAL_MODULES} from './backup-personal.mjs';
import {USER_TAGS_MAX_USERS} from './user-tags-core.mjs';
const tagModule=BACKUP_PERSONAL_MODULES.find(m=>m.id==='userTags');
function btmSources(entry){
 const rows=entry.tagSources;
 if(rows===undefined)return [];
 if(!Array.isArray(rows)||rows.some(r=>!r||typeof r!=='object'||Array.isArray(r)||typeof r.tag!=='string')||new Set(rows.map(r=>r.tag)).size!==rows.length)throw Error('标签来源格式暂不支持合并，原数据未修改');
 return rows;
}
export function mergeBackupTags(current,incoming){
 const base=current===undefined?{version:1,revision:0,scopes:{}}:structuredClone(current);
 if(!base||!base.scopes||typeof base.scopes!=='object'||Array.isArray(base.scopes))throw Error('当前标签格式无效，原数据未修改');
 const scopes=Object.fromEntries(Object.entries(base.scopes).map(([scope,rows])=>[scope,Array.isArray(rows)?rows.map(row=>Object.fromEntries(['uid','name','avatar','tags','revision','updatedAt','tagSources'].filter(k=>Object.hasOwn(row??{},k)).map(k=>[k,row[k]]))):rows]));
 tagModule.parse({version:base.version,revision:base.revision,scopes});
 const saved=tagModule.parse(structuredClone(incoming));
 const next=structuredClone(base),changed=[];let addedTags=0,restoredSources=0;
 for(const [scope,rows]of Object.entries(saved.scopes)){
  for(const row of rows){
   if(!row.tags.length)continue;
   const entries=next.scopes[scope]??=[],index=entries.findIndex(e=>e.uid===row.uid),old=entries[index];
   if(!old){
    if(entries.length>=USER_TAGS_MAX_USERS)throw Error('合并后某账号超过 5000 位标签用户，原数据未修改');
    btmSources(row);entries.push(structuredClone(row));next.scopes[scope]=entries;changed.push(entries.at(-1));addedTags+=row.tags.length;continue;
   }
   const extra=row.tags.filter(t=>!old.tags.includes(t));
   if(old.tags.length+extra.length>5)throw Error('合并后 UID '+row.uid+' 超过 5 个标签，请先整理标签；本次未导入');
   const existing=btmSources(old),imported=btmSources(row),known=new Set(existing.map(r=>r.tag));
   const addSources=imported.filter(r=>row.tags.includes(r.tag)&&!known.has(r.tag));
   if(!extra.length&&!addSources.length)continue;
   const merged={...old,tags:[...old.tags,...extra]};
   if(!old.tags.length){merged.name=row.name;merged.avatar=row.avatar;}
   if(addSources.length)merged.tagSources=[...existing,...addSources];
   entries[index]=merged;changed.push(merged);addedTags+=extra.length;restoredSources+=addSources.filter(r=>old.tags.includes(r.tag)).length;
  }
 }
 if(changed.length){
  const revision=Math.max(base.revision,saved.revision)+1;if(!Number.isSafeInteger(revision))throw Error('标签修订号已超出范围，原数据未修改');
  next.revision=revision;for(const entry of changed)entry.revision=revision;
 }
 return {data:next,changed:changed.length>0,addedTags,restoredSources};
}
