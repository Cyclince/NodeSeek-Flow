import {ACCOUNT_CARD_LABELS} from './account-card-cache.mjs';
export function accountCardView(doc,record){
  const make=(tag,cls,text)=>{const n=doc.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  const root=make('section','flow-account-cache');root.dataset.flowOwned='';root.setAttribute('inert','');root.setAttribute('aria-label','账号信息缓存，正在更新');root.setAttribute('aria-busy','true');
  const head=make('div','user-head'),photo=make('a',''),avatar=make('img','avatar-normal');
  avatar.alt='';if(record.avatar){avatar.src=record.avatar;avatar.addEventListener('error',()=>avatar.remove(),{once:true});photo.append(avatar);}
  const menu=make('div','menu'),tools=make('div','flow-account-tools');
  const paths={签到:'M8 2v4M16 2v4M3 9h18M3 4h18v17H3zM8 14l3 3 5-6',转账:'M4 3h16v18H4zM7 9h10l-3-3M17 15H7l3 3',设置:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1z',屏蔽:'M3 6h18v12H3zM7 10h2v4H7zM15 10h2v4h-2z',登出:'M10 4H3v16h7M9 12h12m-5-5 5 5-5 5'};
  for(const title of record.tools){const span=make('span','');span.setAttribute('aria-hidden','true');const icon=doc.createElementNS('http://www.w3.org/2000/svg','svg'),path=doc.createElementNS(icon.namespaceURI,'path');for(const [key,value]of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round'}))icon.setAttribute(key,value);path.setAttribute('d','M4 6h16M4 12h16M4 18h16M8 3v6M16 9v6M10 15v6');icon.append(path);const key=Object.keys(paths).find(k=>title.includes(k)||k==='屏蔽'&&/Block|隐藏|显示/.test(title));if(key)icon.firstChild.setAttribute('d',paths[key]);span.append(icon);tools.append(span);}
  menu.append(make('span','flow-account-name',record.name),tools);head.append(photo,menu);
  const stats=make('div','user-stat');
  for(let c=0;c<2;c++){const col=make('div','stat-block');for(let r=0;r<4;r++){const i=c*4+r,row=make('div',''),cell=make('a',''),line=make('span','flow-stat-display');if(i===3&&parseInt(record.values[i],10)>0)line.classList.add('flow-unread');line.append(make('span','',ACCOUNT_CARD_LABELS[i]),make('span','flow-stat-value',record.values[i]));cell.append(line);row.append(cell);col.append(row);}stats.append(col);}
  const footer=make('div','flow-account-cache-footer','正在更新账号信息…');root.append(head,stats,footer);return root;
}
