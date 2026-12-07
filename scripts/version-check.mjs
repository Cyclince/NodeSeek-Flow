import {readFile} from 'node:fs/promises';
import {checkedProductVersion} from '../src/extension-version.mjs';
export async function checkVersions(root=new URL('../',import.meta.url)){
 const read=async path=>JSON.parse(await readFile(new URL(path,root),'utf8'));
 const [manifest,pkg,lock]=await Promise.all(['src/manifest.json','package.json','package-lock.json'].map(read));
 const version=checkedProductVersion(manifest.version);
 for(const [name,value] of [['package.json',pkg.version],['package-lock.json',lock.version],['package-lock.json root',lock.packages?.['']?.version]]){
  if(value!==version)throw Error(`${name}: version must match manifest.json`);
 }
 return version;
}
