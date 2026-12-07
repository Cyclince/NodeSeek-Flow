import {flowIcon} from './appearance-dom.mjs';
import {tagSourceRecord} from './user-tag-sources-core.mjs';
export function userTagSourceView(doc,tagIcon=()=>flowIcon(doc,'pen')){
 const node=(tag,cls,text)=>{const n=doc.createElement(tag);n.className='flow-uts-'+cls;if(text!==undefined)n.textContent=text;return n;};
 function description(source){
  if(!source)return '未记录来源';
  if(source.kind==='manager')return '「标签管理」中添加';
  if(source.kind==='list')return '帖子列表';
  if(source.kind==='profile')return '个人主页';
  if(source.kind==='card')return '用户资料卡';
  if(source.kind==='message')return '私信会话';
  const place=source.floor===0?'主帖':source.floor>0?'第 '+source.floor+' 楼':'帖子';
  return source.kind==='preview'?'帖子预览 · '+place:place;
 }
 function context(parent,source){
  if(source?.url){const a=node('a','post'),title=node('span','title',source.title),arrow=flowIcon(doc,'external');arrow.setAttribute('aria-hidden','true');a.href=source.url;a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('aria-label',source.title+'（新标签页）');a.append(title,arrow);parent.append(a);}
  parent.append(node('span','meta',description(source)));
 }
 function records(entry){
  if(!entry?.tags.length)return null;
  const details=node('details','details'),summary=node('summary','summary','标签来源'),body=node('div','records');const chevron=flowIcon(doc,'arrow');chevron.firstChild.setAttribute('d','m9 5 7 7-7 7');chevron.classList.add('flow-uts-chevron');summary.prepend(tagIcon());summary.append(chevron);details.append(summary,body);
  for(const tag of entry.tags){
   const item=node('div','record'),head=node('div','record-heading');const label=node('strong','tag');label.append(tagIcon(),node('span','tag-text',tag));head.append(label);item.append(head);
   const raw=Array.isArray(entry.tagSources)?entry.tagSources.find(v=>v?.tag===tag):entry.tagSources,record=tagSourceRecord(raw);
   if(record){const date=new Date(record.addedAt),time=node('time','time','标签添加于 '+[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('.'));time.dateTime=date.toISOString();head.append(time);context(item,record.source);}
   else item.append(node('p','missing',raw===undefined?'未记录来源':'来源暂时无法读取'));
   body.append(item);
  }
  return details;
 }
 return {records};
}
