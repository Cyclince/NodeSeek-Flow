// Search labels are local browser language data; no exchange-rate request is made.
const codes = 'CNY USD EUR GBP JPY HKD TWD KRW SGD AUD CAD NZD CHF NOK SEK DKK PLN CZK HUF RON TRY RUB UAH INR IDR MYR THB VND PHP PKR BDT LKR NPR AED SAR QAR KWD BHD OMR ILS ZAR BRL MXN CLP ARS COP PEN EGP NGN KES MAD ISK';
const chinese = new Intl.DisplayNames(['zh-CN'], {type:'currency'});
const english = new Intl.DisplayNames(['en'], {type:'currency'});
const aliases = {CNY:'RMB 人民币',USD:'美元 美金 美刀',HKD:'港币',TWD:'台币',KRW:'韩币',SGD:'新元 新币',AUD:'澳元 澳币',CAD:'加元 加币',NZD:'纽元 纽币',CHF:'瑞郎',MYR:'马币 令吉',IDR:'印尼盾',VND:'越南盾 越南币'};
export const currencies = codes.split(' ').map(code => ({code,name:chinese.of(code),english:english.of(code),aliases:aliases[code] || ''}));
export function searchCurrencies(query) {
  const text = query.trim().toLocaleLowerCase();
  return currencies.filter(item => `${item.code} ${item.name} ${item.english} ${item.aliases}`.toLocaleLowerCase().includes(text));
}
