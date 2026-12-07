import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {buildGreasyFork} from '../userscript/greasyfork.mjs';
import {userscriptFiles} from '../userscript/build.mjs';

const {values}=parseArgs({options:{input:{type:'string'},out:{type:'string'},resources:{type:'string'},local:{type:'boolean',default:false}}});
if(!values.input||!values.out||!values.resources)throw Error('Required: --input <Firefox build> --out <new directory> --resources <base URL>');
const input=pathToFileURL(resolve(values.input)+'/');
const result=await buildGreasyFork(await userscriptFiles(input),{resourceBase:values.resources,local:values.local});
const out=resolve(values.out);await mkdir(out,{recursive:false});
await mkdir(join(out,'assets'));
for(const asset of result.assets)await writeFile(join(out,'assets',asset.filename),asset.content,{flag:'wx'});
const filename='NodeSeek-Flow-'+result.manifest.version+'-GreasyFork.user.js';
await writeFile(join(out,filename),result.output,{flag:'wx'});
const manifest={version:result.manifest.version,localOnly:result.local,resourceBase:result.resourceBase,script:{filename,sha256:result.sha256,bytes:Buffer.byteLength(result.output)},counts:result.counts,assets:result.assets.map(({content,...asset})=>({...asset,bytes:Buffer.byteLength(content)})),libraries:result.libraries.map(({content,...library})=>({...library,bytes:content.length}))};
await writeFile(join(out,'resources.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(manifest,null,2));
