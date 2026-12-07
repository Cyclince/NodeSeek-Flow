import {KEYWORD_HIGHLIGHTS_KEY,keywordHighlightsRecord} from './keyword-highlights-core.mjs';
import {valueRateSettings} from './value-rate-settings.mjs';
import {APPEARANCE_DEFAULTS,appearanceSettings,currentAppearanceFields,readAppearance} from './appearance-core.mjs';
import {DISCUSSION_DEFAULTS,DISCUSSION_KEY,discussionSettings,discussionPatch} from './discussion-settings.mjs';
import {AFFILIATE_DEFAULTS,AFFILIATE_SETTINGS_KEY,affiliateSettings} from './affiliate-settings.mjs';
import {ATTENDANCE_SETTINGS_KEY,attendanceSettings} from './attendance-settings.mjs';
import {LIST_FILTERS_KEY} from './list-filters-core.mjs';
import {configurationObject,listFiltersRecord,quickPhrasesRecord} from './configuration-rules.mjs';

// Shared registry for configuration export, replacement and reset.

export const CONFIGURATION_MODULES=Object.freeze([
 {id:'appearance',writer:'appearance-store.mjs',key:'nseAppearance',version:1,defaults:()=>({version:1,settings:{...APPEARANCE_DEFAULTS}}),async read(raw,storage){return {version:1,settings:await readAppearance(storage)};},parse(raw){configurationObject(raw,['version','settings']);if(raw.version!==1)throw Error('外观配置版本不受支持');return {version:1,settings:appearanceSettings(currentAppearanceFields(raw.settings))};}},
 {id:'discussion',writer:'appearance-store.mjs',key:DISCUSSION_KEY,version:2,defaults:()=>({version:2,settings:{...DISCUSSION_DEFAULTS}}),read(raw){return this.parse(raw===undefined?this.defaults():raw);},parse(raw){configurationObject(raw,['version','settings']);if(![1,2].includes(raw.version))throw Error('评论配置版本不受支持');discussionPatch(raw.settings);return {version:2,settings:discussionSettings(raw)};}},
 {id:'affiliate',writer:'affiliate-settings.mjs',key:AFFILIATE_SETTINGS_KEY,version:1,defaults:()=>structuredClone(AFFILIATE_DEFAULTS),read(raw){return this.parse(raw===undefined?this.defaults():raw);},parse(raw){configurationObject(raw,Object.keys(AFFILIATE_DEFAULTS));return affiliateSettings({...structuredClone(AFFILIATE_DEFAULTS),...raw});}},
 {id:'attendance',writer:'attendance-settings.mjs',key:ATTENDANCE_SETTINGS_KEY,version:1,defaults:()=>attendanceSettings(),read(raw){return this.parse(raw===undefined?this.defaults():raw);},parse(raw){const defaults=attendanceSettings();configurationObject(raw,Object.keys(defaults));const value={...defaults,...raw};if(value.version!==1||!['off','fixed','random'].includes(value.mode))throw Error('签到配置无效');return attendanceSettings(value);}},
 {id:'imageHelper',writer:'configuration-store.mjs',key:'flowNiExternalOnly',version:1,defaults:()=>false,read(raw){return this.parse(raw===undefined?this.defaults():raw);},parse(raw){if(typeof raw!=='boolean')throw Error('图片助手配置无效');return raw;}},
 {id:'listFilters',writer:'list-filters-store.mjs',key:LIST_FILTERS_KEY,version:1,defaults:()=>listFiltersRecord(),read:listFiltersRecord,parse:listFiltersRecord},
 {id:'keywordHighlights',writer:'keyword-highlights-store.mjs',key:KEYWORD_HIGHLIGHTS_KEY,version:1,defaults:()=>keywordHighlightsRecord(),read:keywordHighlightsRecord,parse:keywordHighlightsRecord},
 {id:'valueRates',writer:'value-rates-background.mjs',key:'flowValueDefaultRatesV1',version:1,defaults:()=>valueRateSettings(),read:valueRateSettings,parse:valueRateSettings},
 {id:'quickPhrases',writer:'quick-phrases-store.mjs',key:'flowQuickPhrasesV1',version:1,defaults:()=>quickPhrasesRecord(),read:quickPhrasesRecord,parse:quickPhrasesRecord}
]);
export const CONFIGURATION_KEYS=Object.freeze(CONFIGURATION_MODULES.map(m=>m.key));
export async function configurationSnapshot(storage){
 const raw=await storage.get(CONFIGURATION_KEYS),result={};
 // Read inherited preferences without modifying their source.
 const snapshotStorage={get:async key=>key==='nse'?storage.get(key):raw};
 for(const m of CONFIGURATION_MODULES)result[m.key]=await m.read(raw[m.key],snapshotStorage);
 return result;
}
export function configurationDefaults(){return Object.fromEntries(CONFIGURATION_MODULES.map(m=>[m.key,m.defaults()]));}
export function configurationRevisions(target,current){
 const result=structuredClone(target);
 for(const key of ['flowListFiltersV1','flowQuickPhrasesV1',KEYWORD_HIGHLIGHTS_KEY]){
  const previous=current[key]?.revision;
  const revision=Math.max(Number.isSafeInteger(previous)&&previous>=0?previous:0,result[key].revision)+1;
  if(!Number.isSafeInteger(revision))throw Error('配置修订号已超出范围');
  result[key].revision=revision;
  if(key==='flowQuickPhrasesV1')for(const e of result[key].entries)e.revision=revision;
  else if(key===KEYWORD_HIGHLIGHTS_KEY){if('paletteRevision' in result[key])result[key].paletteRevision=revision;for(const s of Object.values(result[key].scopes)){s.enabledRevision=revision;for(const r of s.rules)r.revision=revision;}}
  else for(const s of Object.values(result[key].scopes)){s.enabledRevision=revision;for(const e of [...s.blockedPosts,...s.titleRules])e.revision=revision;}
 }
 return result;
}
