import {readFile,readdir} from 'node:fs/promises';
import {cloneValue} from './clone.mjs';
import {bundleLocal} from '../scripts/bundle-local.mjs';

const root=new URL('./',import.meta.url);
export async function userscriptFiles(directory){
 const entries=await readdir(directory,{withFileTypes:true});
 if(entries.some(entry=>!entry.isFile()))throw Error('Expected regular build files');
 return Object.fromEntries(await Promise.all(entries.map(async entry=>[entry.name,(await readFile(new URL(entry.name,directory))).toString('base64')])));
}

export async function buildUserscript(files,{credentialStore=true,keyPrompt='NodeImage API Key',stayLocal=false}={}){
 if(!/^[^'\\\r\n]+$/.test(keyPrompt))throw Error('Invalid key prompt');
 const text=name=>{if(!files[name])throw Error('Missing build file: '+name);return Buffer.from(files[name],'base64').toString();};
const manifest=JSON.parse(text('manifest.json'));
const exact=(source,before,after)=>{if(source.split(before).length!==2)throw Error('Expected one adaptation: '+before);return source.replace(before,after);};
let settings=exact(text('settings.js'),'src="icon-128.png"','src="data:image/png;base64,'+files['icon-128.png']+'"');
settings=exact(settings,"'options.html#versions'","'?flow-userscript=options#versions'");
settings=exact(settings,'如需保留，可右键选择「保留 AFF 打开」','保留 AFF：右键链接后，从油猴菜单打开。');
settings=exact(settings,'清理链接中已识别的推广参数。右键选择「保留 AFF 打开」，可临时保留推广参数。','清理链接中已识别的推广参数。临时保留：右键链接后，从油猴菜单选择「保留最近右键链接的 AFF 打开」。');
let bg=manifest.background.scripts.map(text).join('\n');
bg=exact(bg,'bookmarkSnapshotDB(indexedDB)','FlowBodies');
bg=exact(bg,'backupJournalDB(indexedDB)','FlowJournal');
if(credentialStore)bg=exact(bg,'nodeImageCredentialDB(indexedDB)','FlowCredentials');
let connect=exact(text('nodeimage-connect.js'),'window.close()','FlowClose()');
connect=exact(connect,"field.value.trim()","(prompt('"+keyPrompt+"')||'').trim()");
let connectHTML=text('nodeimage-connect.html').match(/<main>[\s\S]*?<\/main>/)[0];
connectHTML=exact(connectHTML,'<label>手动填写 API Key <input type="password" id="key" autocomplete="off" spellcheck="false"></label>','<input type="hidden" id="key" value="">');
connectHTML=exact(connectHTML,'使用密钥','手动输入密钥');
const nativeScripts=manifest.content_scripts.filter(s=>s.world==='MAIN'&&s.matches.some(p=>p.includes('nodeseek.com'))).flatMap(s=>s.js.map(name=>({name,code:text(name),allFrames:!!s.all_frames,idle:s.run_at==='document_idle',notification:s.matches.some(p=>p.includes('/notification'))})));
const settingsLoadingHTML=text('options.html').match(/<div id="app">([\s\S]*?)<\/div>/)?.[1];
if(!settingsLoadingHTML)throw Error('Settings loading markup is missing');
const data={manifest,appearanceCSS:text('appearance.css'),settingsCSS:text('settings.css'),settingsLoadingHTML,connectHTML,connectCSS:text('nodeimage-connect.css'),nqCSS:text('nq-site.css'),nqNative:text('nq-site-native.js'),nativeScripts};
const fn=(name,body,extra='')=>`${name}(chrome,globalThis,fetch${extra}){\nconst window=document.defaultView,top=window.top;\n${body}\n}`;
const build=`(()=>{const structuredClone=${cloneValue.toString()};return {...${JSON.stringify(data)},\n${[
 fn('background',bg,',FlowBodies,FlowJournal,FlowCredentials'),fn('boot',text('appearance-boot.js')),
 fn('content',text('nq-xterm.js')+'\n'+text('content.js')),
 fn('settings',settings+'\nreturn settingsPage(document,chrome,{popupMode,rememberAppearance(settings){try{writeAppearanceHint(window.localStorage,settings);}catch{}}});',',popupMode'),
 fn('connect',connect,',FlowClose'),fn('nodeimage',text('nodeimage-site.js')),fn('nq',text('nq-site.js'))
].join(',\n')}\n};})()`;
const metadata=[['name',stayLocal?'NodeSeek Flow (Stay local)':'NodeSeek Flow'],['namespace','nodeseek-flow.userscript'],['version',stayLocal?manifest.version+'-stay.1':manifest.version],['description',manifest.description],['author','undcc'],['license','MIT'],['icon','data:image/png;base64,'+files['icon-128.png']],
 ...['https://www.nodeseek.com/*','https://nodeseek.com/*','https://www.nodeimage.com/','https://nodequality.com/r/*'].map(x=>['match',x]),
 ...['www.nodeseek.com','nodeseek.com','api.222556.xyz','api.nodeimage.com','www.nodeimage.com','nodequality.com','i.111666.best','111666.best'].map(x=>['connect',x]),
 ['run-at','document-start'],['sandbox','DOM'],
 ...(stayLocal?[['inject-into','content']]:['GM_getValue','GM_setValue','GM_deleteValue','GM_listValues'].map(x=>['grant',x])),
 ...['GM_addValueChangeListener','GM_removeValueChangeListener','GM_getTab','GM_saveTab','GM_openInTab','GM_registerMenuCommand','GM_unregisterMenuCommand','GM_addElement','GM_addStyle','GM_xmlhttpRequest','GM_info','window.close','window.focus'].map(x=>['grant',x])];
const header='// ==UserScript==\n'+metadata.map(([k,v])=>'// @'+k+' '+v).join('\n')+'\n// ==/UserScript==\n';
const adapter=await bundleLocal(new URL('runtime.mjs',root));
const gm=`(()=>{const plain=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value));return {getValue:async(...args)=>plain(GM_getValue(...args)),setValue:async(key,value)=>{GM_setValue(key,plain(value));},deleteValue:async key=>{GM_deleteValue(key);},listValues:async()=>plain(GM_listValues()),addValueChangeListener:(key,fn)=>GM_addValueChangeListener(key,(key,before,after,remote)=>fn(key,plain(before),plain(after),remote)),removeValueChangeListener:GM_removeValueChangeListener,getTab:()=>new Promise(resolve=>GM_getTab(value=>resolve(plain(value)))),saveTab:async tab=>{GM_saveTab(plain(tab));},openInTab:GM_openInTab,focus:()=>window.focus(),close:()=>window.close(),registerMenuCommand:GM_registerMenuCommand,addElement:GM_addElement,addStyle:GM_addStyle,xmlHttpRequest:GM_xmlhttpRequest,info:plain(GM_info)};})()`;
const license=await readFile(new URL('../LICENSE',root),'utf8');
const notices=[license,text('re2js-LICENSE.txt'),text('xterm-LICENSE.txt')].map(s=>s.replaceAll('*/','* /')).join('\n\n');
const output=header+'/*\n'+notices+'\n*/\n(async()=>{\n"use strict";\nconst build='+build+';\nconst adapter='+adapter+';\nconst context=typeof __stay_us_context_s!=="undefined"?__stay_us_context_s:null;\nawait adapter.startUserscript('+gm+',build,context,context?GM_unregisterMenuCommand:undefined);\n})().catch(error=>console.error("NodeSeek Flow:",error.stack||error.message));\n';
return {manifest,output,fixture:'module.exports='+build+';\n',nativeScripts:nativeScripts.map(s=>s.name)};
}
