export function checkedProductVersion(version){
 if(typeof version!=='string'||!/^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){0,3}$/.test(version)||version.split('.').some(n=>Number(n)>65535)||!version.split('.').some(n=>Number(n)>0))throw Error('插件版本信息无效');
 return version;
}
export function extensionVersion(runtime=globalThis.chrome?.runtime){
 return checkedProductVersion(runtime?.getManifest?.().version);
}
