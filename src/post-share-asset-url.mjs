export function postShareImageURL(value) {
  try {
    const url=new URL(value);
    if(url.protocol!=='https:'||url.port||url.username||url.password||url.search||url.hash
      ||!['i.111666.best','111666.best'].includes(url.hostname)
      ||!/^\/image\/[a-zA-Z0-9_-]{1,180}\.(png|jpe?g|gif|webp|avif)$/i.test(url.pathname))return null;
    return url.href;
  } catch {return null;}
}
