
// Load native sticker images from the original site.
const stickerRange=(first,last,pad,ext)=>Array.from({length:last-first+1},(_,i)=>String(first+i).padStart(pad,'0')+ext);
export const MESSAGE_STICKERS=[
 {group:'ac',label:'AC娘',files:[...stickerRange(1,54,2,'.png'),...stickerRange(1001,1040,4,'.png'),...stickerRange(2001,2055,4,'.png')]},
 {group:'yct',label:'洋葱头',files:stickerRange(1,22,3,'.gif')},
 {group:'xhj',label:'小黄鸡',files:stickerRange(1,32,3,'').map((v,i)=>v+([1,2,3,5,6,7,11,22,24,25,31,32].includes(i+1)?'.png':'.gif'))},
 {group:'emoji',label:'Fluent',video:true,files:stickerRange(0,48,2,'')}
];
export const MESSAGE_STICKER_MAP=new Map(MESSAGE_STICKERS.flatMap(g=>g.files.map(file=>[g.group+file.split('.')[0],{...g,file}])));
export function stickerMedia(doc,key,origin='',{picker=false}={}){
 const item=MESSAGE_STICKER_MAP.get(key);if(!item)return null;
 const media=doc.createElement(item.video&&!picker?'video':'img'),url=origin+'/static/image/sticker/'+item.group+'/'+item.file;
 media.className='flow-message-sticker';media.setAttribute('aria-label',key);
 if(item.video&&!picker){media.width=100;media.height=100;media.muted=true;media.loop=true;media.autoplay=true;media.playsInline=true;media.preload='none';const src=doc.createElement('source');src.src=url+'.webm';src.type='video/webm';media.append(src);}
 else{media.src=url+(item.video?'.png':'');media.alt=key;media.loading='lazy';}
 return media;
}
