import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {buildUserscript,userscriptFiles} from '../userscript/build.mjs';

const root=new URL('../',import.meta.url);
execFileSync(process.execPath,[fileURLToPath(new URL('scripts/check.mjs',root)),'--target','firefox'],{stdio:'inherit'});
const {manifest,output}=await buildUserscript(await userscriptFiles(new URL('dist-firefox/',root)));
const path=new URL('dist-userscript/NodeSeek-Flow-'+manifest.version+'.user.js',root);
assert.equal(await readFile(path,'utf8'),output,'Userscript differs from current source and Firefox build');
execFileSync(process.execPath,['--check',fileURLToPath(path)],{stdio:'inherit'});
console.log('Userscript syntax and build match.');
