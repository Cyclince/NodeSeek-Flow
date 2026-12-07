import {cbCheckSnapshot,cbHttp,cbTags} from './bookmark-snapshot.mjs';
// Store full text and declared HTTP media URLs. Saving never fetches media bytes.
export async function captureBookmarkBody(body,signal){
  if(signal?.aborted)throw Error('已取消');
  const doc=body.ownerDocument,seen=new Map(),media=[];
  function src(n){
    const declared=n.getAttribute('data-original')||n.getAttribute('data-src')||n.currentSrc||n.getAttribute('src')||n.querySelector('source[src]')?.getAttribute('src');
    // Fetch linked originals only on the same image host; skip web pages.
    const anchor=n.localName==='img'&&n.closest('a[href]');
    if(declared&&anchor&&cbHttp(anchor.href)){
      const original=new URL(anchor.href),shown=new URL(declared,doc.baseURI);
      if(original.origin===shown.origin&&/\.(?:png|apng|jpe?g|gif|webp|avif)(?:$)/i.test(original.pathname)&&!original.hash)return original.href;
    }
    return declared;
  }
  function walk(n){
    if(n.nodeType===3)return [n.data];if(n.nodeType!==1)return [];
    if(n.matches('script,style,template,noscript,form,input,button,textarea,.signature,[data-flow-owned],.flow-discussion-context'))return [];
    if(n.matches('img,video,audio')){
      const ref=src(n),alt=n.getAttribute('alt')||n.getAttribute('aria-label')||n.title||'';
      let url;try{url=ref&&cbHttp(new URL(ref,doc.baseURI).href);}catch{}
      // Temporary blob/data sources cannot be revisited as a lightweight URL.
      if(!url)return [alt||'[评论附件]'];
      const kind=n.localName==='img'?'image':n.localName,key=kind+':'+url;
      if(!seen.has(key)){if(media.length>=256)throw Error('单条评论附件过多');seen.set(key,media.length);media.push({kind,url});}
      return [{t:'media',i:seen.get(key),alt,sticker:/\/static\/image\/sticker\//.test(new URL(url).pathname)||n.matches('.sticker,.emoji,.emoticon')}];
    }
    const c=[...n.childNodes].flatMap(walk),t=n.localName;
    if(t==='iframe'||t==='object'||t==='embed')throw Error('这条评论含有不能离线保存的嵌入内容');
    if(!cbTags.has(t))return c;
    if(t==='a'){const href=cbHttp(n.href);return href&&!n.querySelector('img,video,audio')?[{t,c,href}]:c;}
    return [{t,c}];
  }
  const nodes=[...body.childNodes].flatMap(walk);
  return cbCheckSnapshot({v:2,nodes,media});
}
