import {copyFile,mkdir,writeFile} from 'node:fs/promises';
import {buildExtension} from './build-extension.mjs';
import {buildUserscript,userscriptFiles} from '../userscript/build.mjs';

const stayLocal=process.argv.slice(2).includes('--stay');
if(process.argv.slice(2).some(arg=>arg!=='--stay'))throw Error('Unknown userscript build argument');
const {dist}=await buildExtension({target:'firefox'});
const {manifest,output}=await buildUserscript(await userscriptFiles(dist),{stayLocal});
const out=new URL('../dist-userscript/',import.meta.url);
await mkdir(out,{recursive:true});
const filename=stayLocal?'NodeSeek-Flow-Stay.user.js':'NodeSeek-Flow-'+manifest.version+'.user.js';
await writeFile(new URL(filename,out),output);
if(stayLocal)await copyFile(new URL('../userscript/safari-startup.css',import.meta.url),new URL('NodeSeek-Flow-Safari.css',out));
console.log('Built '+filename);
