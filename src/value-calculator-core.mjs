// Calendar dates are civil days, independent of DST.
export const periods = {30:'月付 · 30 天',90:'季付 · 90 天',180:'半年 · 180 天',365:'年付 · 365 天',730:'两年 · 730 天',1095:'三年 · 1095 天'};
export function day(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return NaN;
  const stamp = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0,10) === value ? stamp / 86400000 : NaN;
}
export function calculate(v) {
  const finite=n=>Number.isFinite(n)?n:null;
  const numeric=value=>value==null||String(value).trim()===''?null:finite(Number(value));
  const price=numeric(v.price),period=numeric(v.period==='custom'?v.days:v.period),days=period>0?period:null;
  const rate=v.currency==='CNY'?1:numeric(v.rate),remaining=finite(day(v.expiry)-day(v.trade));
  const left=remaining===null?null:Math.max(0,remaining);
  const original=price!==null&&days!==null&&left!==null?finite(price*left/days):null;
  const value=original!==null&&rate!==null?finite(original*rate):null;
  const pricing=v.pricing==='premium'?'premium':'sale',entered=numeric(v[pricing]);
  const sale=pricing==='sale'?entered:entered!==null&&value!==null?finite(value+entered):null;
  const premium=pricing==='premium'?entered:entered!==null&&value!==null?finite(entered-value):null;
  const fees=[];
  for(const [index,fee] of (Array.isArray(v.fees)?v.fees:[]).entries()){
    const amount=numeric(fee.amount),currency=fee.currency||'CNY',id=fee.id??index;
    if(amount===null||amount===0)continue;
    const feeRate=currency==='CNY'?1:currency===v.currency?rate:numeric(fee.rate);
    const converted=feeRate===null?null:finite(amount*feeRate);
    fees.push({id,name:String(fee.name||'').replace(/[\r\n\t]+/g,' ').trim().slice(0,24)||`其他费用 ${index+1}`,amount,currency,rate:feeRate,value:converted===null?null:finite(Math.round(converted*100)/100)});
  }
  const feeCents=fees.every(fee=>fee.value!==null)?finite(fees.reduce((sum,fee)=>sum+Math.round(fee.value*100),0)):null;
  const feeTotal=feeCents===null?null:feeCents/100;
  const finalPrice=sale===null||feeCents===null?null:finite((Math.round(sale*100)+feeCents)/100);
  return {errors:{},quoteValid:sale!==null&&premium!==null,days,left,original,value,rate,daily:price!==null&&rate!==null&&days!==null?finite(price*rate/days):null,
    expired:remaining!==null&&remaining<=0,sale,premium,pricing,fees,feeTotal,finalPrice,mediatorEnabled:v.mediatorEnabled===true||v.mediatorEnabled==='on'};
}
