// Check image availability without modifying the report.
// Only 404, 410 or a host placeholder proves absence.

export async function nqCheckImages(images,{request=globalThis.fetch,timeout=6000}={}){
 const cache=new Map();
 const probe=async value=>{
  let url;try{url=new URL(value);}catch{return {state:'unknown'};}
  if(url.origin!=='https://i.111666.best'||url.username||url.password||url.search||url.hash||!/^\/image\/[A-Za-z0-9]+\.(?:webp|png|jpe?g)$/.test(url.pathname))return {state:'unknown'};
  const controller=new AbortController();let timer;
  const expired=new Promise(resolve=>{timer=setTimeout(()=>{controller.abort();resolve({state:'unknown'});},timeout);});
  const result=(async()=>{
   try{
    const response=await request(url.href,{method:'HEAD',credentials:'omit',referrerPolicy:'no-referrer',redirect:'follow',cache:'no-store',signal:controller.signal});
    const final=new URL(response.url);
    if(final.origin==='https://111666.best'&&final.pathname==='/404.png')return {state:'missing',status:404};
    if(final.origin!==url.origin||final.pathname!==url.pathname)return {state:'unknown'};
    if(response.status===404||response.status===410)return {state:'missing',status:response.status};
    return {state:response.ok&&/^image\//i.test(response.headers.get('content-type')||'')?'ok':'unknown'};
   }catch{return {state:'unknown'};}
  })();
  try{return await Promise.race([result,expired]);}finally{clearTimeout(timer);}
 };
 return Promise.all(images.slice(0,2).map(async image=>{
  if(!cache.has(image.url))cache.set(image.url,probe(image.url));
  return {section:image.section,...await cache.get(image.url)};
 }));
}
