import {readFile} from 'node:fs/promises';
import {RELEASE_NOTES} from '../src/release-notes.mjs';
import {checkedReleaseNotes,compareReleaseVersions} from '../src/update-notice-core.mjs';
export async function checkReleaseNotes(){
 const {version}=JSON.parse(await readFile(new URL('../src/manifest.json',import.meta.url),'utf8'));
 const entries=checkedReleaseNotes(RELEASE_NOTES);
 if(!entries.some(e=>compareReleaseVersions(e.version,version)===0))throw Error('当前版本缺少用户指定的更新记录及提醒决定');
 if(entries.some(e=>compareReleaseVersions(e.version,version)>0))throw Error('更新记录包含尚未安装的未来版本');
 return {version,versions:entries.map(e=>e.version)};
}
