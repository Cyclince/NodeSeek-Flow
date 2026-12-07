
export const cbTags=new Set('p div blockquote pre code strong b em i u s del sup sub br hr ul ol li h1 h2 h3 h4 h5 h6 table thead tbody tr th td a span'.split(' '));
export const cbMaxBytes=24*1024*1024,cbMaxText=2*1024*1024;
export const cbMime=/^(?:image\/(?:png|apng|jpeg|gif|webp|avif|bmp|svg\+xml|x-icon)|video\/(?:webm|mp4)|audio\/(?:mpeg|mp4|ogg|wav|webm))$/;
export const cbHttp=s=>{try{const u=new URL(s);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password?u.href:null;}catch{return null;}};
export function cbCheckSnapshot(s){
  if(![1,2].includes(s?.v)||!Array.isArray(s.nodes)||!Array.isArray(s.media)||s.media.length>256)throw Error('评论格式无法保存');
  let chars=0,count=0,encoded=0;
  for(const m of s.media){
    if(s.v===2){
      if(!m||!['image','video','audio'].includes(m.kind)||typeof m.url!=='string'||m.url.length>16384||!cbHttp(m.url)||Object.keys(m).some(k=>!['kind','url'].includes(k)))throw Error('附件地址不受支持');
      chars+=m.url.length;if(chars>cbMaxText)throw Error('评论文字过大');continue;
    }
    if(!cbMime.test(m?.mime)||typeof m.data!=='string'||!m.data.length||(encoded+=m.data.length)>4*Math.ceil(cbMaxBytes/3)+1024||!/^[A-Za-z0-9+/]+={0,2}$/.test(m.data))throw Error('附件格式或大小不受支持');
  }
  function check(n,d){
    if(d>64||++count>40000)throw Error('评论结构过大');
    if(typeof n==='string'){chars+=n.length;}
    else if(n?.t==='media'){
      if(!Number.isInteger(n.i)||!s.media[n.i]||typeof n.alt!=='string')throw Error('附件不完整');
      chars+=n.alt.length;
    }else{
      if(!cbTags.has(n?.t)||!Array.isArray(n.c)||(n.href&&!cbHttp(n.href)))throw Error('评论格式无法保存');
      if(n.href)chars+=n.href.length;
      n.c.forEach(c=>check(c,d+1));
    }
    if(chars>cbMaxText)throw Error('评论文字过大');
  }
  s.nodes.forEach(n=>check(n,0));return s;
}
