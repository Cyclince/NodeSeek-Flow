import {mkdir,writeFile} from 'node:fs/promises';
import {buildExtension} from './build-extension.mjs';
import {buildUserscript,userscriptFiles} from '../userscript/build.mjs';

const {dist}=await buildExtension({target:'firefox'});
const {manifest,output}=await buildUserscript(await userscriptFiles(dist));
const out=new URL('../dist-userscript/',import.meta.url);
await mkdir(out,{recursive:true});
await writeFile(new URL('NodeSeek-Flow-'+manifest.version+'.user.js',out),output);
console.log('Built NodeSeek-Flow-'+manifest.version+'.user.js');
