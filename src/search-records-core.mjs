export const SEARCH_RECORDS_KEY='flowSearchRecordsV1';
export const SEARCH_RECORDS_ORIGINS=['https://www.nodeseek.com','https://nodeseek.com'];
export const SEARCH_RECORDS_LIMITS=[10,20,50,100];
export const searchRecordIdentity=r=>JSON.stringify([r.query,r.scope,r.category]);
const srInteger=n=>Number.isSafeInteger(n)&&n>=0;
const srObject=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function searchNativeRecord(r){
 if(!srObject(r)||typeof r.query!=='string'||!r.query.length||r.query.length>10000||!['post','user','google'].includes(r.scope)||!(r.category===null||typeof r.category==='string'&&r.category.length<=1000))throw Error('搜索记录格式不受支持，请保留原数据');
 return structuredClone(r);
}
export function searchRecordsState(raw){
 const s=raw===undefined?{version:1,revision:0,limit:20,origins:{},records:[],receipts:{}}:structuredClone(raw);
 if(!srObject(s)||s.version!==1||!srInteger(s.revision)||!SEARCH_RECORDS_LIMITS.includes(s.limit)||!srObject(s.origins)||!srObject(s.receipts)||!Array.isArray(s.records))throw Error('搜索记录版本不受支持，请保留原数据');
 for(const [origin,v]of Object.entries(s.origins))if(!SEARCH_RECORDS_ORIGINS.includes(origin)||!srObject(v)||v.imported!==true||!Array.isArray(v.categories)||v.categories.some(c=>!Array.isArray(c)||c.length!==2||!c.every(x=>typeof x==='string'&&x.length<=1000)))throw Error('搜索记录来源无效');
 for(const r of s.records){searchNativeRecord(r.value);if(!srObject(r)||typeof r.id!=='string'||!/^[a-z0-9-]{36}$/.test(r.id)||!Object.hasOwn(s.origins,r.origin)||!srInteger(r.pin)||!srInteger(r.revision)||r.revision>s.revision)throw Error('搜索记录条目无效');}
 if(new Set(s.records.map(r=>r.id)).size!==s.records.length)throw Error('搜索记录标识重复');
 for(const [id,o]of Object.entries(s.receipts))if(!/^[a-z0-9-]{36}$/.test(id)||!SEARCH_RECORDS_ORIGINS.includes(o))throw Error('搜索记录保存回执无效');
 return s;
}
export function searchRecordsView(s,origin){
 const records=s.records.filter(r=>!origin||r.origin===origin).map(r=>({...r.value,id:r.id,pin:r.pin,revision:r.revision,origin:r.origin}));
 return {revision:s.revision,limit:s.limit,records,categories:origin?s.origins[origin]?.categories:undefined,origins:s.origins};
}
export function searchRecordsProjection(s,origin){return s.records.filter(r=>r.origin===origin).slice(0,10).map(r=>structuredClone(r.value));}
export function searchRecordsImport(s,origin,records,categories,uuid){
 if(!SEARCH_RECORDS_ORIGINS.includes(origin)||!Array.isArray(records)||records.length>100)throw Error('原站搜索记录格式不受支持');
 records=records.map(searchNativeRecord);
 if(!Array.isArray(categories)||categories.some(c=>!Array.isArray(c)||c.length!==2||c.some(x=>typeof x!=='string'||x.length>1000)))throw Error('搜索分类格式无效');
 if(Object.hasOwn(s.origins,origin))return false;
 s.origins[origin]={imported:true,categories:structuredClone(categories)};
 // Copy every old record, including unknown fields and duplicate identities.
 s.records.push(...records.map(value=>({id:uuid(),origin,value,pin:0,revision:s.revision+1})));
 return true;
}

export function searchRecordsOldBackup(current,origins,uuid){
 const s=searchRecordsState(current);let changed=false;
 for(const [origin,records]of Object.entries(origins)){
  if(!s.origins[origin]){searchRecordsImport(s,origin,records,[['all','全部']],uuid);changed=true;continue;}
  for(const raw of records){const value=searchNativeRecord(raw);if(s.records.some(r=>r.origin===origin&&searchRecordIdentity(r.value)===searchRecordIdentity(value)))continue;s.records.push({id:uuid(),origin,value,pin:0,revision:s.revision+1});changed=true;}
 }
 if(changed)s.revision++;
 return s;
}

export function searchRecordsEqual(a,b){
 if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&searchRecordsEqual(a[k],b[k]));
}
