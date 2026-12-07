import {AFFILIATE_RULES} from './affiliate-rules.mjs';
const affiliateRulesByHost=new Map();
for(const r of AFFILIATE_RULES){const group=affiliateRulesByHost.get(r.host)||[];group.push(r);affiliateRulesByHost.set(r.host,group);}
const affiliateProtectedKey=/^(?:x-amz-.+|x-goog-.+|signature|policy|key-pair-id|sig|sign|hmac|token|access_token|id_token)$/i;
const affiliateRouteKeys=new Set(['pid','gid','id','plan','planId','productId','nodeId','areaId','regionId','typeId','zoneId','cmd','action','to','redirect']);
function affiliateFields(query){
  if(query.includes(';'))throw Error('ambiguous_query');
  return query?query.split('&').map(raw=>{
    const at=raw.indexOf('=');return {raw,key:decodeURIComponent((at<0?raw:raw.slice(0,at)).replace(/\+/g,' ')),value:decodeURIComponent((at<0?'':raw.slice(at+1)).replace(/\+/g,' '))};
  }):[];
}
function affiliateInspect(input){
  if(typeof input!=='string'||!input||input.length>16384||/[\u0000-\u0020\u007f\\]/.test(input)||/%(?![\da-f]{2})/i.test(input))throw Error('invalid_url');
  const url=new URL(input),parts=/^(https?:\/\/[^/?#]+)([^?#]*)(?:\?([^#]*))?(#.*)?$/i.exec(input);
  if(!parts||url.username||url.password||url.port||url.pathname!==(parts[2]||'/'))throw Error('unsupported_url');
  const fields=affiliateFields(parts[3]||'');
  const hashFields=parts[4]?.includes('?')?affiliateFields(parts[4].slice(parts[4].indexOf('?')+1)):[];
  if([...fields,...hashFields].some(f=>affiliateProtectedKey.test(f.key)))throw Error('signed_or_authorized');
  if(/\/(?:oauth|authorize|callback|reset-password|resetpassword|pay|payment|checkout)(?:[/.]|$)/i.test(url.pathname))throw Error('protected_route');
  for(const items of [fields,hashFields])for(const k of affiliateRouteKeys)if(items.filter(f=>f.key===k).length>1)throw Error('ambiguous_route');
  return {url,parts,fields,hashFields};
}
function affiliateRebuild(p,fields,path=p.parts[2],hash=p.parts[4]||''){
  const q=fields.map(f=>f.raw).join('&');return p.parts[1]+path+(q?'?'+q:'')+hash;
}
export function cleanAffiliateUrl(input,{enabled=false,excludedHosts=[]}={}){
  const keep=reason=>({url:input,changed:false,reason,removedKeys:[],ruleId:null});
  if(!enabled)return keep('disabled');
  let p;try{p=affiliateInspect(input);}catch(error){return keep(error.message);}
  if(excludedHosts.includes(p.url.hostname))return keep('excluded_host');
  for(const r of affiliateRulesByHost.get(p.url.hostname)||[]){
    if(r.path!==undefined&&r.path!==p.url.pathname||r.prefix&&!p.url.pathname.startsWith(r.prefix)||r.pattern&&!new RegExp(r.pattern).test(p.url.pathname))continue;
    if(r.requires?.some(k=>!p.fields.some(f=>f.key===k)))continue;
    let output=input,removed=[];
    if(r.action==='exact'){
      if(input!==r.input)continue;output=r.output;
    }else if(r.action==='explicit-target'){
      if(p.fields.length!==1||p.fields[0].key!=='to'||p.parts[4])continue;
      const to=p.fields[0].value;
      if(!/^products\/[a-zA-Z0-9_/-]+$/.test(to)||to.includes('..')||to.includes('//'))continue;
      output=p.parts[1]+'/'+to;removed=['to'];
    }else if(r.action==='path'){
      if(r.noQuery&&p.fields.length)continue;output=affiliateRebuild(p,p.fields,r.toPath);
    }else if(r.action==='hash-query'){
      if(!p.parts[4]?.startsWith('#'+r.hashPath+'?'))continue;
      removed=p.hashFields.filter(f=>r.keys.includes(f.key)).map(f=>f.key);
      if(!removed.length)continue;
      const query=p.hashFields.filter(f=>!r.keys.includes(f.key)).map(f=>f.raw).join('&');
      output=affiliateRebuild(p,p.fields,p.parts[2],'#'+r.hashPath+(query?'?'+query:''));
    }else{
      removed=p.fields.filter(f=>r.keys.includes(f.key)).map(f=>f.key);
      if(!removed.length)continue;
      let kept=p.fields.filter(f=>!r.keys.includes(f.key));
      if(r.action==='whmcs'){
        const pid=p.fields.find(f=>f.key==='pid');
        if(!p.fields.some(f=>f.key==='aff')||!/^\d+$/.test(pid?.value||'')||p.fields.some(f=>!['aff','aff_rtype','pid','coupon','promo','promocode','billingcycle','currency','language'].includes(f.key)&&!/^configoption\[\d+\]$/.test(f.key)))continue;
        kept=[{raw:'a=add'},...kept];
      }
      output=affiliateRebuild(p,kept,r.toPath||p.parts[2]);
    }
    if(output===input)continue;
    try{const end=affiliateInspect(output);if(excludedHosts.includes(end.url.hostname))return keep('excluded_host');}
    catch{return keep('invalid_result');}
    return {url:output,changed:true,reason:'cleaned',ruleId:r.id,removedKeys:[...new Set(removed)]};
  }
  return keep('no_rule');
}
