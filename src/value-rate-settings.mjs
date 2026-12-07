import {defaultRatesRecord} from './value-calculator-rates.mjs';
export function valueRateSettings(raw={schema:1,rates:{}}){
 if(!raw||raw.schema!==1||!raw.rates||typeof raw.rates!=='object'||Array.isArray(raw.rates)||Object.keys(raw).some(k=>!['schema','rates'].includes(k)))throw Error('默认汇率配置无效');
 const rates=defaultRatesRecord(raw);
 if(Object.keys(rates).length!==Object.keys(raw.rates).length||Object.values(raw.rates).some(r=>!r||Object.keys(r).some(k=>!['value','date'].includes(k))))throw Error('默认汇率配置无效');
 return {schema:1,rates};
}
