import {rateDefaults} from './value-calculator-rate-defaults.mjs';
export const RATE_URL='https://api.222556.xyz/v1/rates';
export const DEFAULTS_KEY='flowValueDefaultRatesV1';
export const validRate=value=>typeof value==='number'&&Number.isFinite(value)&&value>0&&value<=1e8;
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export function parseRates(payload,now=Date.now()){
 const fetched=Date.parse(payload?.fetchedAt);
 if(payload?.schemaVersion!==1||payload.base!=='CNY'||payload.refreshStatus!=='ok'||!Number.isFinite(fetched)||fetched>now+300000||now-fetched>=8*3600000||payload.rates?.CNY?.rateToCNY!==1)throw Error('汇率数据不可用');
 const rates={CNY:1},dates={CNY:''};
 for(const code of Object.keys(rateDefaults.rates)){
  if(code==='CNY')continue;const r=payload.rates?.[code];
  if(!r)continue;
  if(!validRate(r.rateToCNY)||!validDate(r.asOf)||Date.parse(r.asOf)>now+86400000||r.source!=='frankfurter')throw Error('汇率数据格式无效');
  rates[code]=r.rateToCNY;dates[code]=r.asOf;
 }
 if(Object.keys(rates).length<2)throw Error('没有可用的外币汇率');
 return {rates,dates,fetchedAt:payload.fetchedAt};
}
export function defaultRatesRecord(saved){
 const values={};
 if(saved?.schema===1)for(const [code,entry] of Object.entries(saved.rates||{}))if(code!=='CNY'&&Object.hasOwn(rateDefaults.rates,code)&&validRate(entry?.value)&&validDate(entry.date))values[code]={value:entry.value,date:entry.date};
 return values;
}
export function localRate(code,overrides){return overrides[code]||{value:rateDefaults.rates[code],date:rateDefaults.date};}
export function nextDefault(overrides,code,value,date){
 if(code==='CNY'||!Object.hasOwn(rateDefaults.rates,code)||!validRate(value)||!validDate(date))throw Error('请输入大于 0 的有效默认汇率');
 return {...overrides,[code]:{value,date}};
}
