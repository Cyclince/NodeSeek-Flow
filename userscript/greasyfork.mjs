import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {parse} from '@babel/parser';
import prettier from 'prettier';
import {buildUserscript} from './build.mjs';

const root=new URL('../',import.meta.url);
const cssNames=['appearanceCSS','settingsCSS','connectCSS','nqCSS'];
const nativeNames=['message-composer-native.js','platform-stickers-native.js'];
const hash=value=>createHash('sha256').update(value).digest('hex');
const format=value=>prettier.format(value,{parser:'babel',printWidth:100,useTabs:true});
const nativeCode=value=>'"("+(function(){\n'+value+'\n}).toString()+")();"';
function walk(value,visit){
 if(!value||typeof value!=='object')return;
 if(Array.isArray(value)){value.forEach(item=>walk(item,visit));return;}
 visit(value);for(const [key,item]of Object.entries(value))if(key!=='loc')walk(item,visit);
}
function replace(source,edits){
 let end=source.length;
 for(const edit of edits.sort((a,b)=>b.start-a.start)){
  assert(edit.end<=end,'Overlapping build replacements');
  source=source.slice(0,edit.start)+edit.text+source.slice(edit.end);end=edit.start;
 }
 return source;
}

export function loadGreasyForkResources(read,names,counts){
 const css={};
 for(const [key,name]of Object.entries(names.css)){
  const value=read(name);
  if(typeof value!=='string'||!value.trim())throw Error('Missing stylesheet resource');
  css[key]=value;
 }
 const emojis=JSON.parse(read(names.emojis));
 if(emojis?.version!==1||!Array.isArray(emojis.PLATFORM_STICKERS)||emojis.PLATFORM_STICKERS.length!==counts.groups||
  !emojis.PLATFORM_STICKERS.every(group=>typeof group.id==='string'&&typeof group.name==='string'&&typeof group.prefix==='string'&&Array.isArray(group.items)&&group.items.every(item=>typeof item.id==='string'&&typeof item.name==='string'&&typeof item.shortcode==='string'&&typeof item.url==='string'&&item.url.startsWith('https://')))||
  emojis.PLATFORM_STICKERS.reduce((n,group)=>n+group.items.length,0)!==counts.stickers||
  !Array.isArray(emojis.UNICODE_EMOJI?.items)||emojis.UNICODE_EMOJI.items.length!==counts.unicode||
  !emojis.UNICODE_EMOJI.items.every(item=>typeof item.id==='string'&&typeof item.name==='string'&&typeof item.value==='string'&&typeof item.section==='string'))throw Error('Invalid emoji resource');
 return {css,emojis};
}

export async function buildGreasyFork(files,{resourceBase,local=false}={}){
 const base=new URL(resourceBase);
 assert(!base.username&&!base.password&&!base.search&&!base.hash&&base.pathname.endsWith('/'),'Invalid resource base');
 assert(base.protocol==='https:'||(local&&base.protocol==='http:'&&base.hostname==='127.0.0.1'),'HTTPS resource base required');
 const original=await buildUserscript(files),source=original.output,edits=[],assets=[],libraries=[];
 let build;
 const regex=[];
 walk(parse(source),node=>{
  if(node.type==='VariableDeclarator'&&node.id.name==='build'){assert(!build);build=node;}
  if(node.type==='VariableDeclarator'&&node.id.name==='FlowListRE2')regex.push(node);
 });
 assert(build&&regex.length===2,'Unexpected userscript layout');
 const object=build.init.callee.body.body.find(node=>node.type==='ReturnStatement').argument;
 const data=object.properties.find(node=>node.type==='SpreadElement').argument.properties;
 const property=name=>{const values=data.filter(node=>(node.key.name??node.key.value)===name);assert.equal(values.length,1);return values[0].value;};
 const resourceNames={css:{},emojis:'flowEmojis'};
 function resource(name,content,extension){
  const sha256=hash(content),filename=name+'-'+sha256+'.'+extension;
  const url=new URL(filename,base).href+'#sha256='+sha256;
  assets.push({name,filename,content,sha256,url});return name;
 }
 for(const name of cssNames){
  const node=property(name);assert.equal(node.type,'StringLiteral');
  resourceNames.css[name]=resource(name,node.value,'css');
  edits.push({start:node.start,end:node.end,text:'flowResources.css.'+name});
 }
 const nativeNode=property('nativeScripts'),scripts=JSON.parse(source.slice(nativeNode.start,nativeNode.end));
 const catalog={version:1};let datasets=0;
 for(const script of scripts){
  const replacements=[];
  walk(parse(script.code),node=>{
   if(node.type!=='VariableDeclarator'||!['PLATFORM_STICKERS','UNICODE_EMOJI'].includes(node.id.name))return;
   assert(nativeNames.includes(script.name),'Unexpected emoji consumer');
   const value=JSON.parse(script.code.slice(node.init.start,node.init.end)),key=node.id.name;
   if(key in catalog)assert.deepEqual(value,catalog[key]);else catalog[key]=value;
   replacements.push({start:node.init.start,end:node.init.end,text:'FlowGreasyForkEmoji.'+key});datasets++;
  });
  script.code=format(replace(script.code,replacements));
 }
 assert.equal(datasets,4,'Both native consumers must contain the same data');
 resource(resourceNames.emojis,JSON.stringify(catalog,null,'\t')+'\n','json');
 edits.push({start:nativeNode.start,end:nativeNode.end,text:'['+scripts.map(({code,...metadata})=>'({...'+JSON.stringify(metadata)+',code:'+nativeCode(code)+'})').join(',\n')+']'});
 const nq=property('nqNative');edits.push({start:nq.start,end:nq.end,text:nativeCode(format(nq.value))});
 for(const node of regex)edits.push({start:node.init.start,end:node.init.end,text:'FlowGreasyForkDeps.RE2JS'});
 const xterm=Buffer.from(files['nq-xterm.js'],'base64').toString();
 const xtermIndex=source.indexOf(xterm);
 assert(xtermIndex>=0&&source.indexOf(xterm,xtermIndex+1)<0,'Expected one xterm bundle');
 edits.push({start:xtermIndex,end:xtermIndex+xterm.length,text:'globalThis.Terminal=FlowGreasyForkDeps.Terminal;'});
 for(const [name,path,url]of [
  ['xterm','node_modules/@xterm/xterm/lib/xterm.js','https://cdn.jsdelivr.net/npm/@xterm/xterm@5.5.0/lib/xterm.js'],
  ['re2js','node_modules/re2js/build/index.umd.js','https://cdn.jsdelivr.net/npm/re2js@2.10.0/build/index.umd.js']
 ]){
  const content=await readFile(new URL(path,root));
  if(name==='xterm')assert.equal(content.toString(),xterm);
  const sha256=hash(content);libraries.push({name,url:url+'#sha256='+sha256,sha256,content});
 }
 const counts={groups:catalog.PLATFORM_STICKERS.length,stickers:catalog.PLATFORM_STICKERS.reduce((n,g)=>n+g.items.length,0),unicode:catalog.UNICODE_EMOJI.items.length};
 const dependencies='const FlowGreasyForkDeps={Terminal:globalThis.Terminal,RE2JS:globalThis.RE2JS?.RE2JS};\nif(typeof FlowGreasyForkDeps.Terminal!=="function"||typeof FlowGreasyForkDeps.RE2JS!=="function")throw Error("Missing userscript library");\n';
 const resources='const flowResources=('+loadGreasyForkResources.toString()+')(GM_getResourceText,'+JSON.stringify(resourceNames)+','+JSON.stringify(counts)+');\n';
 assert.equal(source.slice(build.start-6,build.start),'const ');
 edits.push({start:build.start-6,end:build.start-6,text:dependencies+resources});
 const end=source.indexOf('const adapter=',build.end);assert(end>build.end);
 const inject='for(const script of build.nativeScripts){if('+JSON.stringify(nativeNames)+'.includes(script.name))script.code="(()=>{const FlowGreasyForkEmoji="+JSON.stringify(flowResources.emojis)+";\\n"+script.code+"\\n})();";}\n';
 edits.push({start:end,end,text:inject});
 let output=replace(source,edits);
 const header=['// @homepageURL https://github.com/undcc/NodeSeek-Flow','// @supportURL https://github.com/undcc/NodeSeek-Flow/issues',...libraries.map(library=>'// @require '+library.url),...assets.map(asset=>'// @resource '+asset.name+' '+asset.url),'// @grant GM_getResourceText'].join('\n');
 output=output.replace('// ==/UserScript==',header+'\n// ==/UserScript==');
 output=format(output);
 assert(Buffer.byteLength(output)<2000000,'Greasy Fork candidate exceeds the conservative size budget');
 return {manifest:original.manifest,output,assets,libraries,counts,local,resourceBase:base.href,sha256:hash(output)};
}
