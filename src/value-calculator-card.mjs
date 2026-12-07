import {SHARE_BRAND_DATA_URL} from './post-share-brand.mjs';
import {day} from './value-calculator-core.mjs';
import {drawSignature,premiumColor} from './value-calculator-card-styles.mjs';
import {drawSelectedCard} from './value-calculator-selected-styles.mjs';
export const cardStyles=[{id:'default',name:'默认'},{id:'obsidian',name:'黑金'},{id:'airmail',name:'邮票'},{id:'boarding',name:'登机牌'}];
// A deterministic local PNG: the preview and download use the same Blob.
let logoPromise;
const logo=()=>logoPromise??=(new Promise(resolve=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>resolve(null);image.src=SHARE_BRAND_DATA_URL;}));
const number=v=>v==null||v===''||!Number.isFinite(Number(v))?'—':Number(v).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const methodNames={original:'原邮',email:'改邮',push:'PUSH',exchange:'交易所',root:'ROOT',other:'其他'};
function drawResultCard(v,r,rateNotes,brand){
 const ready=!!r;
 r??={days:Number(v.period==='custom'?v.days:v.period)||null,left:null,value:null,original:null,sale:null,premium:null,finalPrice:null,daily:null};
 const feeRows=ready?r.fees:(v.fees||[]).filter(fee=>Number(fee.amount)>0).map(fee=>({...fee,value:null,amount:null}));
 const feeHeight=feeRows.length?26+feeRows.length*44:0,detailHeight=190+feeHeight;
 const rateHeight=Math.max(1,rateNotes.length)*32,detailTop=430,footer=detailTop+detailHeight+20,height=footer+rateHeight+48;
 const canvas=document.createElement('canvas');canvas.width=1400;canvas.height=height;
 const c=canvas.getContext('2d'),ink='#1e293b',muted='#64748b',line='#e2e8f0',blue='#365f88';
 const rect=(x,y,w,h,color,radius=0)=>{c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,radius);c.fill();};
 const text=(value,x,y,size=26,color=ink,weight=400,max=1288,align='left')=>{c.textAlign=align;c.fillStyle=color;let chosen=size;c.font=`${weight} ${chosen}px -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif`;while(c.measureText(String(value)).width>max&&chosen>14){chosen--;c.font=`${weight} ${chosen}px -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif`;}c.fillText(String(value),x,y);};
 const rule=y=>rect(56,y,1288,2,line),amount=n=>n==null?'—':`¥ ${number(n)}`;
 const mediator=v.mediatorEnabled===true||v.mediatorEnabled==='on';
 rect(0,0,1400,height,'#fff');rect(0,0,1400,8,ink);
 text('VPS 剩余价值',56,70,30,ink,600);rule(98);
 text('剩余价值 · CNY',56,148,25,muted);text(amount(r.value),52,228,76,ink,600,850);text(`${number(r.original)} ${v.currency}`,58,266,24,muted);
 text('剩余天数',1344,148,25,muted,400,280,'right');text(`${r.left??'—'} 天`,1344,223,52,blue,600,280,'right');text(`/ ${r.days??'—'} 天`,1344,266,24,muted,400,280,'right');
 const progress=ready?Math.max(0,Math.min(1,r.left/r.days)):0;rect(56,294,1288,8,'#edf1f5',4);if(progress)rect(56,294,1288*progress,8,'#91a5ba',4);
 const meta=[['续费金额',`${number(v.price)} ${v.currency} / ${r.days??'—'} 天`],['交付方式',methodNames[v.method]||'—'],['交易日期',Number.isFinite(day(v.trade))?v.trade:'—'],['到期日期',Number.isFinite(day(v.expiry))?v.expiry:'—']];
 meta.forEach(([label,value],i)=>{const x=56+i*336;text(label,x,346,24,muted);text(value,x,384,26,ink,500,280);});rule(412);
 const premiumInk=premiumColor(r.premium,muted),quoteTop=detailTop+feeHeight;
 if(feeRows.length){text('其他费用',56,detailTop+24,24,muted);feeRows.forEach((fee,i)=>{text(fee.name||'其他费用',260,detailTop+24+i*44,24,ink,400,440);text(`${number(fee.amount)} ${fee.currency} · 折合 ${amount(fee.value)}`,1344,detailTop+24+i*44,23,muted,400,600,'right');});rule(quoteTop);}
 const hasFees=feeRows.length>0,termSize=hasFees?42:50,premiumX=hasFees?390:500;
 text('剩余价值',56,quoteTop+30,24,muted);text(amount(r.value),56,quoteTop+112,termSize,ink,500,hasFees?240:310);
 text(r.premium<0?'折价':'溢价',premiumX,quoteTop+30,24,premiumInk);text(r.premium==null?'—':amount(Math.abs(r.premium)),premiumX,quoteTop+112,termSize,premiumInk,500,hasFees?240:310);
 text(r.premium<0?'−':'+',hasFees?332:425,quoteTop+106,34,premiumInk,400,40,'center');
 if(hasFees){text('其他费用',720,quoteTop+30,24,muted);text(amount(r.feeTotal),720,quoteTop+112,42,ink,500,210);text('+',666,quoteTop+106,34,muted,400,40,'center');}
 text('=',hasFees?978:870,quoteTop+106,34,muted,400,40,'center');
 text('最终交易金额',1344,quoteTop+30,24,muted,400,hasFees?330:430,'right');text(amount(r.finalPrice),1344,quoteTop+112,hasFees?68:80,ink,600,hasFees?330:430,'right');text(mediator?'含中介费':'不含中介费',1344,quoteTop+154,22,muted,400,430,'right');
 rule(footer);rateNotes.forEach((note,i)=>text(note,56,footer+48+i*32,18,muted,400,850));
 drawSignature(c,brand,1344,footer+48+(Math.max(1,rateNotes.length)-1)*32,muted);
 c.strokeStyle='#cbd5e1';c.lineWidth=2;c.strokeRect(1,1,canvas.width-2,canvas.height-2);
 return canvas;
}
const renderCanvas=(v,r,rateNotes,brand,style)=>drawSelectedCard(v,r,rateNotes,brand,style)||drawResultCard(v,r,rateNotes,brand);
export function placeholderResultCard(v,style='default'){return renderCanvas(v,null,[`汇率 1 ${v.currency} = — CNY`],null,style).toDataURL('image/png');}
export async function renderResultCard(v,r,rateNotes,style='default'){
 const brand=await logo();await document.fonts.ready;
 const canvas=renderCanvas(v,r,rateNotes,brand,style);
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG generation failed')),'image/png'));
}
