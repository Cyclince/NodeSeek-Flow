import {postShareImageURL} from './post-share-asset-url.mjs';

export function postShareAssetService(extensionId,{request=globalThis.fetch,prepareRequest,timeoutMs=12000,maxBytes=20*1024*1024}={}) {
  const active=new Map(),cancelled=new Map();
  function scope(sender) {
    if(sender?.id!==extensionId||!Number.isInteger(sender.tab?.id)||sender.tab.id<0
      ||!Number.isInteger(sender.frameId)||sender.frameId<0)throw Error('分享图片来源无效');
    let url;try{url=new URL(sender.url);}catch{throw Error('分享图片来源无效');}
    if(!['https://www.nodeseek.com','https://nodeseek.com'].includes(url.origin)||url.username||url.password
      ||!/^\/post-[1-9]\d*-[1-9]\d*\/?$/.test(url.pathname))throw Error('分享图片来源无效');
    return `${sender.tab.id}:${sender.frameId}:${sender.documentId||url.href}`;
  }
  function imageType(bytes) {
    const ascii=(a,b)=>String.fromCharCode(...bytes.subarray(a,b));
    if(bytes[0]===137&&ascii(1,4)==='PNG'&&bytes[4]===13&&bytes[5]===10)return 'image/png';
    if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
    if(['GIF87a','GIF89a'].includes(ascii(0,6)))return 'image/gif';
    if(ascii(0,4)==='RIFF'&&ascii(8,12)==='WEBP')return 'image/webp';
    if(ascii(4,8)==='ftyp'&&['avif','avis'].includes(ascii(8,12)))return 'image/avif';
    return '';
  }
  return {async message(message,sender) {
    const owner=scope(sender);
    if(typeof message.id!=='string'||!/^[a-zA-Z0-9-]{8,80}$/.test(message.id))throw Error('图片请求无效');
    const key=owner+':'+message.id;
    if(message.type==='post-share:cancel') {
      active.get(key)?.controller.abort();
      if(!cancelled.has(key)&&cancelled.size<512)cancelled.set(key,setTimeout(()=>cancelled.delete(key),timeoutMs));
      return {cancelled:true};
    }
    if(message.type!=='post-share:asset')throw Error('图片请求无效');
    if(cancelled.has(key))throw Error('已取消生成');
    const url=postShareImageURL(message.url);if(!url)throw Error('此图片来源暂不支持导出');
    if(active.has(key)||active.size>=8||[...active.values()].filter(v=>v.owner===owner).length>=4)throw Error('图片正在读取，请稍后重试');
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
    active.set(key,{owner,controller});
    let release;
    try {
      if(prepareRequest)release=await prepareRequest(url,{signal:controller.signal});
      if(controller.signal.aborted)throw Error('图片读取已取消或超时');
      const response=await request(url,{method:'GET',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:controller.signal});
      if(!response.ok||response.redirected)throw Error('图片无法读取，请稍后重试');
      if(Number(response.headers.get('content-length'))>maxBytes)throw Error('图片过大，暂时无法生成');
      if(!/^image\/(png|jpeg|gif|webp|avif)(?:;|$)/i.test(response.headers.get('content-type')||''))throw Error('图片返回内容无效');
      const reader=response.body?.getReader();if(!reader)throw Error('图片读取失败');
      const parts=[];let length=0;
      try {
        for(;;) {
          if(controller.signal.aborted)throw Error('图片读取已取消或超时');
          const {done,value}=await reader.read();if(done)break;length+=value.byteLength;
          if(length>maxBytes)throw Error('图片过大，暂时无法生成');parts.push(value);
        }
      } catch(error){await reader.cancel().catch(()=>{});throw error;}
      if(controller.signal.aborted)throw Error('图片读取已取消或超时');
      const bytes=new Uint8Array(length);let offset=0;
      for(const part of parts){bytes.set(part,offset);offset+=part.length;}
      const mime=imageType(bytes);if(!mime)throw Error('图片返回内容无效');
      let binary='';for(let start=0;start<bytes.length;start+=32768)binary+=String.fromCharCode(...bytes.subarray(start,start+32768));
      return {dataURL:`data:${mime};base64,${btoa(binary)}`,bytes:length};
    } catch(error) {
      if(controller.signal.aborted)throw Error('图片读取已取消或超时');
      if(error instanceof TypeError)throw Error('图床限制直接读取图片，暂时无法导出');
      throw error;
    } finally {clearTimeout(timer);active.delete(key);await release?.();}
  }};
}
