export const KEYWORD_HIGHLIGHTS_KEY='flowKeywordHighlightsV1';
export const KEYWORD_HIGHLIGHT_TONES=Object.freeze(['amber','blue','green','purple','orange','rose']);
export const KEYWORD_HIGHLIGHT_LABELS=Object.freeze(['暖黄','柔蓝','柔绿','柔紫','柔橙','柔玫']);
export const KEYWORD_HIGHLIGHT_HEX=Object.freeze(['#FFE49A','#BEDFFF','#BCE8D3','#D8C6F6','#FFD2AF','#F7C1D4']);
export function khNormalizeHex(value){if(typeof value!=='string')return null;let h=value.trim().replace(/^#/,'');if(/^[0-9a-f]{3}$/i.test(h))h=[...h].map(c=>c+c).join('');return /^[0-9a-f]{6}$/i.test(h)?'#'+h.toUpperCase():null;}
export const khToneValid=t=>KEYWORD_HIGHLIGHT_TONES.includes(t)||typeof t==='string'&&/^#[0-9A-F]{6}$/.test(t);
export const khToneHex=t=>KEYWORD_HIGHLIGHT_HEX[KEYWORD_HIGHLIGHT_TONES.indexOf(t)]||t;
export function khColorInk(hex){const a=hex.slice(1).match(/../g).map(n=>parseInt(n,16)/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4),l=a[0]*.2126+a[1]*.7152+a[2]*.0722;return (l+.05)/.05>=1.05/(l+.05)?'#000000':'#FFFFFF';}
export function khValidatePalette(colors){if(!Array.isArray(colors)||colors.length>6||colors.some(t=>!khToneValid(t))||new Set(colors.map(khToneHex)).size!==colors.length)throw Error('highlights_palette');return [...colors];}
export const khPalette=state=>({colors:[...(state.palette??KEYWORD_HIGHLIGHT_TONES)],revision:state.paletteRevision??state.revision});
export const khExpired=(rule,now=Date.now())=>rule.expiresAt!=null&&rule.expiresAt<=now;
export function khExpiry(duration='forever',hours,now=Date.now(),previous){if(duration==='keep'&&previous)return previous.expiresAt??null;if(duration==='forever')return null;const n=duration==='12'?12:duration==='custom'?Number(hours):NaN;if(!Number.isInteger(n)||n<1||n>8760)throw Error('highlights_duration');return now+n*3600000;}
export const khScopeValid=s=>typeof s==='string'&&/^https:\/\/(?:www\.)?nodeseek\.com\|(?:guest|[1-9]\d{0,15})$/.test(s);
const khInteger=n=>Number.isSafeInteger(n)&&n>=0;
const khObject=(o,keys)=>{if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).some(k=>!keys.includes(k)))throw Error('highlights_data');};
export function khParse(value,tone='amber',caseSensitive=false){
 if(typeof value!=='string'||typeof caseSensitive!=='boolean'||!khToneValid(tone))throw Error('highlights_data');
 value=value.trim();if(!value)throw Error('highlights_empty');if(value.length>64)throw Error('highlights_length');
 if(/[\u0000-\u001f\u007f]/.test(value))throw Error('highlights_text');
 return {value,tone,caseSensitive};
}
export const khSameRule=(a,b)=>a.caseSensitive===b.caseSensitive&&(a.caseSensitive?a.value===b.value:a.value.toLowerCase()===b.value.toLowerCase());
export function keywordHighlightsRecord(raw){
 const state=raw===undefined?{version:1,revision:0,scopes:{}}:structuredClone(raw);
 khObject(state,['version','revision','scopes','palette','paletteRevision']);
 if(state.version!==1||!khInteger(state.revision))throw Error('highlights_data');
 if('palette' in state||'paletteRevision' in state){khValidatePalette(state.palette);if(!khInteger(state.paletteRevision)||state.paletteRevision>state.revision)throw Error('highlights_data');}
 if(!state.scopes||typeof state.scopes!=='object'||Array.isArray(state.scopes)||Object.keys(state.scopes).length>100)throw Error('highlights_data');
 for(const [scope,s]of Object.entries(state.scopes)){
  if(!khScopeValid(scope))throw Error('highlights_sender');khObject(s,['enabled','enabledRevision','rules']);
  if(typeof s.enabled!=='boolean'||!khInteger(s.enabledRevision)||s.enabledRevision>state.revision||!Array.isArray(s.rules)||s.rules.length>200)throw Error('highlights_data');
  for(const r of s.rules){
   khObject(r,['id','value','tone','caseSensitive','createdAt','revision','expiresAt']);
   if(typeof r.id!=='string'||!/^[a-z0-9-]{36}$/.test(r.id)||!khInteger(r.createdAt)||!khInteger(r.revision)||r.revision<1||r.revision>state.revision)throw Error('highlights_data');
   if('expiresAt' in r&&r.expiresAt!==null&&(!khInteger(r.expiresAt)||r.expiresAt<r.createdAt))throw Error('highlights_data');
   const parsed=khParse(r.value,r.tone,r.caseSensitive);if(parsed.value!==r.value)throw Error('highlights_data');
  }
  if(new Set(s.rules.map(r=>r.id)).size!==s.rules.length||s.rules.some((r,i)=>s.rules.slice(0,i).some(a=>khSameRule(a,r))))throw Error('highlights_data');
 }
 return state;
}
export function keywordHighlightRanges(text,rules){
 const matches=[];
 for(const rule of rules){
  if(!rule.value||khExpired(rule))continue;
  const pattern=new RegExp(rule.value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),rule.caseSensitive?'gu':'giu');
  for(const match of text.matchAll(pattern))matches.push({start:match.index,end:match.index+match[0].length,tone:rule.tone});
 }
 matches.sort((a,b)=>a.start-b.start||b.end-a.end);
 const ranges=[];
 for(const match of matches){const last=ranges.at(-1);if(last&&match.start<last.end)last.end=Math.max(last.end,match.end);else ranges.push({...match});}
 return ranges;
}
