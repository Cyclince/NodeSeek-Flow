// Bundle static local modules in isolated scopes; no runtime eval or imports.

import {readFile} from 'node:fs/promises';
export async function bundleLocal(entry,{externals={}}={}){
 const records=new Map(),parts=[];
 async function visit(url){
  const name=url.pathname.split('/').at(-1);
  if(externals[name])return externals[name];
  if(records.has(url.href))return records.get(url.href);
  const id='module'+records.size;records.set(url.href,id);
  let text=await readFile(url,'utf8');const bindings=[];
  for(const match of [...text.matchAll(/^import\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"];?\s*$/gm)]){
   if(!match[2].startsWith('./'))throw Error('Only explicit local imports are supported');
   const dependency=await visit(new URL(match[2],url));bindings.push(`const {${match[1]}}=${dependency};`);text=text.replace(match[0],'');
  }
  const names=[...text.matchAll(/^export\s+(?:async\s+)?(?:function|const|let)\s+(\w+)/gm)].map(m=>m[1]);
  text=text.replace(/^export /gm,'');if(/^import |\bimport\.meta\b/m.test(text))throw Error('Unsupported module syntax: '+name);
  parts.push(`const ${id}=(()=>{\n${bindings.join('\n')}\n${text}\nreturn {${names.join(',')}};\n})();`);return id;
 }
 const result=await visit(entry);return `(()=>{\n${parts.join('\n')}\nreturn ${result};\n})()`;
}
