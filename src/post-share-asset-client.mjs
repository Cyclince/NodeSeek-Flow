export function postShareAssetReader(runtime,account='') {
  if(!runtime?.sendMessage)return null;
  return (url,{signal}={})=>new Promise((resolve,reject)=>{
    if(signal?.aborted){reject(Error('已取消生成'));return;}
    const id=crypto.randomUUID();let settled=false;
    const finish=(error,data)=>{if(settled)return;settled=true;signal?.removeEventListener('abort',cancel);if(error)reject(error);else resolve(data);};
    const cancel=()=>{void runtime.sendMessage({type:'post-share:cancel',id,account}).catch(()=>{});finish(Error('已取消生成'));};
    signal?.addEventListener('abort',cancel,{once:true});
    runtime.sendMessage({type:'post-share:asset',id,url,account}).then(reply=>{
      if(!reply?.ok){finish(Error(reply?.error||'图片来源限制读取，暂时无法导出'));return;}
      const data=reply.data;
      if(!Number.isInteger(data?.bytes)||data.bytes<1||data.bytes>20*1024*1024
        ||typeof data.dataURL!=='string'||!/^data:image\/(png|jpeg|gif|webp|avif);base64,[a-zA-Z0-9+/]+=*$/.test(data.dataURL)
        ||data.dataURL.length>28*1024*1024){finish(Error('图片读取结果无效'));return;}
      finish(null,data);
    },()=>finish(Error('插件连接已更新，请刷新帖子后重试')));
  });
}
