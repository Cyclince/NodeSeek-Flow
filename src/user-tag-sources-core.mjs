const tagSourceKinds=new Set(['list','post','preview','profile','message','card','manager']);
export function tagSourceContext(value,origin){
 if(!value||typeof value!=='object'||Array.isArray(value)||!tagSourceKinds.has(value.kind))throw Error('tags_source');
 if(value.kind==='manager')return {kind:'manager'};
 let u;try{u=new URL(value.url);}catch{throw Error('tags_source');}
 if(u.protocol!=='https:'||!['www.nodeseek.com','nodeseek.com'].includes(u.hostname)||u.port||u.username||u.password||origin&&u.origin!==origin)throw Error('tags_source');
 const title=typeof value.title==='string'?value.title.trim():'';
 if(!title||title.length>300||/[\u0000-\u001f\u007f]/.test(title))throw Error('tags_source');
 const out={kind:value.kind,title};
 if(['list','post','preview'].includes(value.kind)){
  if(!/^\/post-[1-9]\d{0,15}-[1-9]\d{0,8}\/?$/.test(u.pathname))throw Error('tags_source');
  out.url=u.origin+u.pathname.replace(/\/$/,'');
  if(value.kind!=='list'&&value.floor!==undefined){if(!Number.isSafeInteger(value.floor)||value.floor<0)throw Error('tags_source');out.floor=value.floor;if(value.floor>0)out.url+='#'+value.floor;}
 }else if(value.kind==='message'){
  const params=new URLSearchParams(u.hash.split('?')[1]||''),to=params.get('to');
  if(!/^\/notification\/?$/.test(u.pathname)||!u.hash.startsWith('#/message?')||params.get('mode')!=='talk'||!to||!(/^[1-9]\d{0,15}$/).test(to))throw Error('tags_source');
  out.url=u.origin+'/notification#/message?mode=talk&to='+to;
 }else{
  if(!/^\/space\/[1-9]\d{0,15}\/?$/.test(u.pathname))throw Error('tags_source');out.url=u.origin+u.pathname.replace(/\/$/,'');
 }
 return out;
}
export function tagSourceRecord(value){
 if(!value||!Number.isSafeInteger(value.addedAt)||value.addedAt<1||value.addedAt>8640000000000000)return null;
 try{return {addedAt:value.addedAt,...(value.source===undefined?{}:{source:tagSourceContext(value.source)})};}catch{return null;}
}
export function tagSourceChanges(previous,tags,message,now,origin){
 const old=previous?.tagSources;
 if(message.sourceFrom===undefined){
  if(old!==undefined&&(!Array.isArray(old)||previous.tags.some(t=>!tags.includes(t)&&old.some(v=>v?.tag===t))))throw Error('tags_source_reload');
  return old;
 }
 const refs=message.sourceFrom;
 if(!Array.isArray(refs)||refs.length!==tags.length||refs.some(t=>t!==null&&(typeof t!=='string'||!previous?.tags.includes(t)))||new Set(refs.filter(t=>t!==null)).size!==refs.filter(t=>t!==null).length)throw Error('tags_source');
 if(old!==undefined&&(!Array.isArray(old)||old.some(v=>!v||typeof v!=='object'||typeof v.tag!=='string')||new Set(old.map(v=>v.tag)).size!==old.length))throw Error('tags_source_reload');
 const source=message.sourceContext===null?null:tagSourceContext(message.sourceContext,origin);
 const next=[];
 for(let i=0;i<tags.length;i++){
  const from=refs[i],record=from===null?null:old?.find(v=>v.tag===from);
  if(record)next.push({...record,tag:tags[i]});
  else if(from===null)next.push({tag:tags[i],addedAt:now,...(source?{source}:{})});
 }
 // Preserve unknown entries until a writer understands their association.
 if(old)for(const record of old)if(!previous.tags.includes(record.tag)&&!tags.includes(record.tag))next.push(record);
 return next.length||old!==undefined?next:undefined;
}
