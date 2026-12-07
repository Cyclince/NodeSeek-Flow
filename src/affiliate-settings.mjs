export const AFFILIATE_SETTINGS_KEY='flowAffiliateSettingsV1';
export const AFFILIATE_DEFAULTS=Object.freeze({version:1,enabled:false,excludedHosts:[]});

export function affiliateHost(value){
  if(typeof value!=='string'||!value||value.length>2048||/[\s\\*\u0000-\u001f\u007f]/.test(value))throw Error('请输入有效域名');
  const full=/^https?:\/\//i.test(value);
  if(!full&&/[/:?#@]/.test(value))throw Error('请填写域名或完整 HTTP(S) 网址');
  const u=new URL(full?value:'https://'+value);
  if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.port)throw Error('域名不能包含账号、密码或端口');
  const host=u.hostname.toLowerCase();
  if(host.length>253||!host.includes('.')||host.split('.').some(s=>!s||s.length>63||!(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(s)))||/^\d+(?:\.\d+){3}$/.test(host))throw Error('请输入有效域名');
  return host;
}
export function affiliateHostsFromText(text){
  if(typeof text!=='string'||text.length>32768)throw Error('域名名单过长');
  const hosts=[];
  for(const [i,line]of text.split(/\r?\n/).entries()){
    if(!line.trim())continue;
    try{const host=affiliateHost(line.trim());if(!hosts.includes(host))hosts.push(host);}
    catch(error){throw Error(`第 ${i+1} 行：${error.message}`);}
    if(hosts.length>200)throw Error('最多保存 200 个域名');
  }
  return hosts;
}
export function affiliateSettings(record){
  if(record===undefined)return {version:1,enabled:false,excludedHosts:[]};
  if(!record||record.version!==1||typeof record.enabled!=='boolean'||!Array.isArray(record.excludedHosts)||record.excludedHosts.length>200)throw Error('AFF 设置格式不受支持，已暂停清理');
  const hosts=record.excludedHosts.map(h=>{if(affiliateHost(h)!==h)throw Error('AFF 域名名单损坏，已暂停清理');return h;});
  return {version:1,enabled:record.enabled,excludedHosts:[...new Set(hosts)]};
}
export class AffiliateSettingsStore{
  constructor(storage){this.storage=storage;this.queue=Promise.resolve();}
  dispatch(message){const job=this.queue.then(()=>this.run(message));this.queue=job.catch(()=>{});return job;}
  async run(message){
    if(!['affiliate:get','affiliate:set-enabled','affiliate:set-excluded-hosts'].includes(message?.type))throw Error('未知 AFF 设置操作');
    const saved=await this.storage.get(AFFILIATE_SETTINGS_KEY),settings=affiliateSettings(saved[AFFILIATE_SETTINGS_KEY]);
    if(message.type==='affiliate:get')return {settings};
    if(message.type==='affiliate:set-enabled'){
      if(typeof message.enabled!=='boolean')throw Error('AFF 开关值无效');settings.enabled=message.enabled;
    }else {
      if(message.baseExcludedHosts!==undefined&&JSON.stringify(message.baseExcludedHosts)!==JSON.stringify(settings.excludedHosts))throw Error('名单已在其他页面修改，输入已保留；请复制后重新打开此页核对。');
      settings.excludedHosts=affiliateHostsFromText(message.text);
    }
    await this.storage.set({[AFFILIATE_SETTINGS_KEY]:settings});return {settings};
  }
}
