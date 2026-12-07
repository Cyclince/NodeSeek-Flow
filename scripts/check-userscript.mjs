import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {buildUserscript,userscriptFiles} from '../userscript/build.mjs';
import {userscriptStorage} from '../userscript/storage.mjs';
import {checkStayCompatibility} from './check-stay-compatibility.mjs';

const root=new URL('../',import.meta.url);
const stayLocal=process.argv.slice(2).includes('--stay');
if(process.argv.slice(2).some(arg=>arg!=='--stay'))throw Error('Unknown userscript check argument');
execFileSync(process.execPath,[fileURLToPath(new URL('scripts/check.mjs',root)),'--target','firefox'],{stdio:'inherit'});
const {manifest,output}=await buildUserscript(await userscriptFiles(new URL('dist-firefox/',root)),{stayLocal});
const filename=stayLocal?'NodeSeek-Flow-Stay.user.js':'NodeSeek-Flow-'+manifest.version+'.user.js';
const path=new URL('dist-userscript/'+filename,root);
assert.equal(await readFile(path,'utf8'),output,'Userscript differs from current source and Firefox build');
execFileSync(process.execPath,['--check',fileURLToPath(path)],{stdio:'inherit'});
if(stayLocal){
 assert(output.includes('// @inject-into content'));
 assert(!output.includes('// @grant GM_getValue'));
 assert.equal(await readFile(new URL('dist-userscript/NodeSeek-Flow-Safari.css',root),'utf8'),await readFile(new URL('userscript/safari-startup.css',root),'utf8'));
 await checkStayCompatibility();
}
let state,changeListener;
const orderKeys=value=>JSON.parse(JSON.stringify(value,(_key,item)=>item&&typeof item==='object'&&!Array.isArray(item)
 ?Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])):item));
const store=userscriptStorage({
 getValue:async()=>state,
 setValue:async(_key,value)=>{state=orderKeys(value);},
 addValueChangeListener:(_key,fn)=>{changeListener=fn;return 1;},
 removeValueChangeListener:()=>{},
});
const settings={theme:'dark',fontSize:16,palette:{primary:'warm',background:'dark'}};
await store.local.set({appearance:settings});
assert.deepEqual(await store.local.get('appearance'),{appearance:settings});
let redundantChange=false;
store.onChanged.addListener(()=>{redundantChange=true;});
changeListener('nsf-us-v1:local',{schema:1,data:{appearance:settings}},state);
assert.equal(redundantChange,false,'Reordered fields are not a settings change');
store.dispose();
console.log('Userscript syntax and build match.');
