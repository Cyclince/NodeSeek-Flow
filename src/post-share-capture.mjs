import {SHARE_BRAND_DATA_URL} from './post-share-brand.mjs';
import {postShareImageURL} from './post-share-asset-url.mjs';
import {compressSharePNG} from './post-share-png.mjs';

export function shareImageSize(width,height,dpr=1) {
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1||width>12000||height>100000)throw Error('帖子尺寸过大，暂时无法生成图片');
  const scale=Math.min(Math.max(1,dpr),2,16000/width,16000/height,Math.sqrt(24000000/(width*height)));
  if(scale<.5)throw Error('帖子过长，无法清晰导出为一张图片');
  return {width:Math.ceil(width*scale),height:Math.ceil(height*scale),scale};
}

export function shareImageName(date=new Date()) {
  const pad=value=>String(value).padStart(2,'0');
  return `NodeSeek-${date.getFullYear()}${pad(date.getMonth()+1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}.png`;
}

// Capture a detached visible-post copy; preserve the original page.
export function freezeSharePost(source,{signal,readAsset}={}) {
  const doc=source.ownerDocument,win=doc.defaultView,fonts=new Set(),tasks=[],assets=new Map();
  const omit='.comment-menu,.flow-share-entry,.flow-profile-card,[data-flow-profile-card],script,style,link,input,textarea,select,form,.md-editor,[contenteditable=true]';
  const context={doc,win,signal,readAsset,assets,bytes:0,active:0,waiters:[]};let nodes=0,pseudoId=0;
  const enqueue=p=>{p.catch(()=>{});tasks.push(p);};
  const styleNode=doc.createElement('style'),pseudoRules=[];
  const copyStyle=(from,to)=>{for(const key of Array.from(from))to.style.setProperty(key,from.getPropertyValue(key),from.getPropertyPriority(key));};
  function addAssets(element,styles) {
    for(const prop of ['background-image','mask-image','-webkit-mask-image','border-image-source','list-style-image']) {
      const value=styles.getPropertyValue(prop);
      if(value&&/url\(/i.test(value))enqueue(embedShareURLs(value,doc.baseURI,context).then(v=>element.style.setProperty(prop,v)));
    }
  }
  function clone(el,isRoot=false) {
    if(signal?.aborted)throw Error('已取消生成');
    if(++nodes>12000)throw Error('帖子内容过多，暂时无法生成图片');
    const styles=win.getComputedStyle(el);
    if(!isRoot&&(el.matches(omit)||styles.display==='none'||styles.visibility==='hidden'||styles.visibility==='collapse'))return null;
    if(el.matches('video'))throw Error('帖子含视频，暂时无法原样生成图片');
    if(el.matches('iframe,object,embed'))throw Error('帖子含暂不支持的嵌入内容，无法原样生成图片');
    const isCanvas=el.matches('canvas'),result=isCanvas?doc.createElement('img'):el.cloneNode(false);
    for(const a of [...result.attributes])if(a.name==='id'||a.name==='class'||a.name.startsWith('data-')||a.name.startsWith('on')||['src','srcset','sizes','autofocus','loading','href','xlink:href'].includes(a.name))result.removeAttribute(a.name);
    if(isCanvas){try{result.src=el.toDataURL('image/png');}catch{throw Error('画布内容不允许导出图片');}}
    copyStyle(styles,result);result.style.setProperty('animation','none');result.style.setProperty('transition','none');result.style.setProperty('caret-color','transparent');
    // A used pixel height would stop margin collapsing in an originally auto-sized block.
    if(el.computedStyleMap?.().get('height')?.toString()==='auto'&&!el.matches('img,canvas'))result.style.height='auto';
    styles.fontFamily.split(',').forEach(f=>fonts.add(f.trim().replace(/^['"]|['"]$/g,'')));
    addAssets(result,styles);
    if(el.matches('img,image')) {
      const url=el.currentSrc||el.src||el.getAttribute('href')||el.getAttribute('xlink:href');
      if(!url)throw Error('有图片尚未加载，请稍后重试');
      if(el.matches('img')&&(!el.complete||!el.naturalWidth))throw Error('有图片尚未加载或已失效，请加载完成后重试');
      // Preserve the inline image baseline until its real bytes are embedded.
      if(el.matches('img'))result.src='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
      enqueue(shareAssetURL(url,context).then(data=>{if(result.localName==='image')result.setAttribute('href',data);else result.src=data;}));
    }
    if(el.matches('use')) {
      const ref=el.getAttribute('href')||el.getAttribute('xlink:href')||'';
      const id=ref.includes('#')?ref.slice(ref.lastIndexOf('#')+1):'';
      const symbol=id&&doc.getElementById(id);
      if(!symbol)throw Error('帖子包含暂时无法导出的图形');
      const group=doc.createElementNS('http://www.w3.org/2000/svg','g');copyStyle(styles,group);
      for(const child of symbol.children){const c=clone(child);if(c)group.append(c);}return group;
    }
    for(const pseudo of ['::before','::after']) {
      const ps=win.getComputedStyle(el,pseudo);
      if(ps.content&&ps.content!=='none'&&ps.content!=='normal'&&ps.display!=='none'){
        const key='flow-share-pseudo-'+(++pseudoId);result.classList.add(key);
        const holder=doc.createElement('span');copyStyle(ps,holder);
        enqueue((async()=>{addAssets(holder,ps);let content=ps.content.replace(/attr\(([^)]+)\)/g,(_,name)=>JSON.stringify(el.getAttribute(name)||''));if(/url\(/.test(content))content=await embedShareURLs(content,doc.baseURI,context);holder.style.content=content;pseudoRules.push('.'+key+pseudo+'{'+holder.style.cssText+'}');})());
      }
    }
    if(!isCanvas)for(const node of el.childNodes){if(node.nodeType===1){const c=clone(node);if(c)result.append(c);}else if(node.nodeType===3)result.append(node.cloneNode());}
    if(el.matches('.content-item'))result.style.height='auto';
    if(el.scrollLeft&&result.firstElementChild)result.firstElementChild.style.transform=`translateX(${-el.scrollLeft}px)`;
    return result;
  }
  const width=source.getBoundingClientRect().width,root=clone(source,true);
  Object.assign(root.style,{width:width+'px',maxWidth:'none',minWidth:'0',height:'auto',maxHeight:'none',margin:'0',position:'relative',inset:'auto',transform:'none',boxSizing:'border-box',overflow:'hidden'});
  const original=win.getComputedStyle(source),muted=original.getPropertyValue('--flow-muted').trim()||original.color;
  const foot=doc.createElement('div');foot.setAttribute('data-share-brand','');
  foot.style.cssText=`display:flex;align-items:center;justify-content:flex-end;gap:4px;padding:${width<=600?'26px 0 12px':'28px 0 16px'};color:${muted};font:${width<=600?'11px':'12px'}/1.6 ${original.fontFamily};white-space:nowrap;`;
  foot.innerHTML=`<span>由</span><img alt="" src="${SHARE_BRAND_DATA_URL}" style="width:16px;height:16px;object-fit:contain;flex:none"><span>NodeSeek Flow 插件生成</span>`;
  root.append(foot,styleNode);
  return {root,width,async ready(){
    for(let i=0;i<tasks.length;i++)await tasks[i];
    styleNode.textContent=pseudoRules.join('\n')+await shareFontCSS(doc,fonts,context);
    await Promise.all([...root.querySelectorAll('img')].map(img=>img.decode?.()));
    if(signal?.aborted)throw Error('已取消生成');
  }};
}

async function shareAssetURL(value,ctx) {
  const url=new URL(value,ctx.doc.baseURI);
  if(url.protocol==='data:')return value;
  if(!['https:','http:','blob:'].includes(url.protocol))throw Error('图片地址不支持导出');
  if(ctx.assets.has(url.href))return ctx.assets.get(url.href);
  if(ctx.assets.size>=150)throw Error('帖子图片过多，请减少内容后重试');
  const job=(async()=>{
    if(ctx.active>=4)await new Promise(resolve=>ctx.waiters.push(resolve));
    ctx.active++;
    try {
    if(ctx.signal?.aborted)throw Error('已取消生成');
    if(ctx.readAsset&&postShareImageURL(url.href)){
      const data=await ctx.readAsset(url.href,{signal:ctx.signal});ctx.bytes+=data.bytes;
      if(ctx.bytes>60*1024*1024)throw Error('帖子图片过大，暂时无法生成');
      return data.dataURL;
    }
    const response=await ctx.win.fetch.call(ctx.win,url.href,{method:'GET',mode:'cors',credentials:url.origin===ctx.win.location.origin?'same-origin':'omit',referrerPolicy:'no-referrer',signal:ctx.signal});
    if(!response.ok)throw Error('部分图片或字体无法读取，请稍后重试');
    const reader=response.body?.getReader(),parts=[];let size=0;
    if(!reader)throw Error('浏览器暂时无法读取图片');
    for(;;){const {done,value:part}=await reader.read();if(done)break;size+=part.byteLength;ctx.bytes+=part.byteLength;if(size>20*1024*1024||ctx.bytes>60*1024*1024){await reader.cancel();throw Error('帖子图片过大，暂时无法生成');}parts.push(part);}
    const blob=new ctx.win.Blob(parts,{type:response.headers.get('content-type')||'application/octet-stream'});
    return await new Promise((resolve,reject)=>{const r=new ctx.win.FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('图片读取失败'));r.readAsDataURL(blob);});
    } finally {ctx.active--;ctx.waiters.shift()?.();}
  })();job.catch(()=>{});ctx.assets.set(url.href,job);return job;
}

async function embedShareURLs(css,base,ctx) {
  const matches=[...css.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/g)];
  for(const match of matches){const value=(match[1]??match[2]??match[3]).trim();if(value.startsWith('#'))continue;const data=await shareAssetURL(new URL(value,base).href,ctx);css=css.replace(match[0],`url("${data}")`);}return css;
}

async function shareFontCSS(doc,fonts,ctx) {
  const rules=[],known=new Set();
  function visit(list,base){for(const r of list){if(r.type===5){const family=r.style.getPropertyValue('font-family').replace(/['"]/g,'').trim();if(fonts.has(family)){known.add(family);rules.push({css:r.cssText,base});}}else if(r.styleSheet){try{visit(r.styleSheet.cssRules,r.href||base);}catch{}}else if(r.cssRules)visit(r.cssRules,base);}}
  for(const sheet of doc.styleSheets){try{visit(sheet.cssRules,sheet.href||doc.baseURI);}catch{/* Cross-origin CSS is not altered or imported into the page. */}}
  for(const font of doc.fonts||[])if(font.status==='loaded'&&fonts.has(font.family.replace(/['"]/g,''))&&!known.has(font.family.replace(/['"]/g,'')))throw Error('当前自定义字体无法导出，请切换可读取的字体后重试');
  return (await Promise.all(rules.map(r=>embedShareURLs(r.css,r.base,ctx)))).join('\n');
}

export async function rasterizeSharePost(snapshot,{signal}={}) {
  const {root,width}=snapshot,doc=root.ownerDocument,win=doc.defaultView;
  await snapshot.ready();
  const height=Math.ceil(root.getBoundingClientRect().height),size=shareImageSize(width,height,win.devicePixelRatio||1);
  const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('width',width);svg.setAttribute('height',height);svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
  const foreign=doc.createElementNS(svg.namespaceURI,'foreignObject');foreign.setAttribute('width','100%');foreign.setAttribute('height','100%');foreign.append(root.cloneNode(true));svg.append(foreign);
  const data='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new win.XMLSerializer().serializeToString(svg));
  const img=new win.Image();img.src=data;await img.decode();if(signal?.aborted)throw Error('已取消生成');
  const canvas=doc.createElement('canvas');canvas.width=size.width;canvas.height=size.height;
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('浏览器无法创建图片');ctx.scale(size.scale,size.scale);ctx.drawImage(img,0,0);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));canvas.width=canvas.height=0;
  if(!blob||!blob.size)throw Error('图片生成失败，请重试');
  return {blob:await compressSharePNG(blob,{signal}),width:size.width,height:size.height};
}
