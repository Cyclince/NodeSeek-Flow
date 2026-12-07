import {readFile,writeFile} from 'node:fs/promises';

export function extensionTarget(value='chrome'){
 if(!['chrome','firefox'].includes(value))throw Error('Unknown extension target: '+value);
 return value;
}
export function targetArgument(args=process.argv.slice(2)){
 if(!args.length)return 'chrome';
 if(args.length!==2||args[0]!=='--target')throw Error('Expected --target chrome|firefox');
 return extensionTarget(args[1]);
}
export function firefoxManifest(manifest,scripts){
 return {...manifest,background:{scripts:[...scripts,'background.js']},browser_specific_settings:{gecko:{
  id:'nodeseek-flow@undcc',strict_min_version:'153.0',
  data_collection_permissions:{required:['personallyIdentifyingInfo','authenticationInfo','personalCommunications','browsingActivity','websiteContent','searchTerms']}
 }}};
}
export async function adaptFirefox(dist){
 const background=await readFile(new URL('background.js',dist),'utf8');
 const loader=/^importScripts\((('[a-z0-9-]+\.js',?)+)\);\n/.exec(background);
 if(!loader)throw Error('Unexpected background dependency loader');
 const scripts=[...loader[1].matchAll(/'([^']+)'/g)].map(m=>m[1]);
 const manifest=JSON.parse(await readFile(new URL('manifest.json',dist),'utf8'));
 await writeFile(new URL('background.js',dist),background.slice(loader[0].length));
 await writeFile(new URL('manifest.json',dist),JSON.stringify(firefoxManifest(manifest,scripts),null,2)+'\n');
}
