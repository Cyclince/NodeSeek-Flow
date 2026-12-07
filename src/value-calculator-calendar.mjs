import {day} from './value-calculator-core.mjs';

const stamp=value=>{
 const normalized=String(value).trim().replaceAll('/','-');
 return Number.isFinite(day(normalized))?normalized:null;
};
const iso=date=>`${String(date.getUTCFullYear()).padStart(4,'0')}-${String(date.getUTCMonth()+1).padStart(2,'0')}-${String(date.getUTCDate()).padStart(2,'0')}`;
const date=value=>new Date(`${value}T00:00:00Z`);
const civil=(year,month,d=1)=>{const value=new Date(0);value.setUTCHours(0,0,0,0);value.setUTCFullYear(year,month,d);return value;};
const today=()=>{const now=new Date();return iso(civil(now.getFullYear(),now.getMonth(),now.getDate()));};
const shiftMonth=(value,delta)=>{const next=civil(value.getUTCFullYear(),value.getUTCMonth()+delta);next.setUTCDate(Math.min(value.getUTCDate(),civil(next.getUTCFullYear(),next.getUTCMonth()+1,0).getUTCDate()));return next;};
const allowed=value=>value.getUTCFullYear()>=1&&value.getUTCFullYear()<=9999;

export function installCalendar(dialog,{beforeOpen=()=>{}}={}){
 const panel=document.createElement('div');panel.className='vc-calendar';panel.id='vc-calendar';panel.hidden=true;panel.role='dialog';panel.setAttribute('aria-label','选择日期');
 panel.innerHTML=`<div class="vc-calendar-head"><button type="button" data-calendar-nav="-1" aria-label="上个月">‹</button><div class="vc-calendar-month"><label class="vc-sr" for="vc-calendar-year">年份</label><input id="vc-calendar-year" autocomplete="off" data-1p-ignore type="number" min="1" max="9999" inputmode="numeric"><span>年</span><label class="vc-sr" for="vc-calendar-month">月份</label><div class="vc-select"><select id="vc-calendar-month">${Array.from({length:12},(_,i)=>`<option value="${i}">${i+1}月</option>`).join('')}</select></div></div><button type="button" data-calendar-nav="1" aria-label="下个月">›</button></div><div id="vc-calendar-grid" role="grid" aria-label="日期"></div><div class="vc-calendar-footer"><button type="button" data-calendar-clear>清除</button><button type="button" data-calendar-today>今天</button></div>`;
 dialog.append(panel);
 const year=panel.querySelector('#vc-calendar-year'),month=panel.querySelector('#vc-calendar-month'),grid=panel.querySelector('#vc-calendar-grid');
 let target=null,cursor=date(today());
 function close(restore=false){if(!target)return;const previous=target;previous.closest('.vc-date').querySelector('button').setAttribute('aria-expanded','false');panel.hidden=true;target=null;if(restore)previous.closest('.vc-date').querySelector('[data-date-part]').focus({preventScroll:true});}
 function place(){if(!target)return;const anchor=target.closest('.vc-date').getBoundingClientRect(),bounds=dialog.getBoundingClientRect(),width=Math.min(332,bounds.width-16);panel.style.width=`${width}px`;panel.style.maxHeight=`${Math.max(160,bounds.height-24)}px`;const height=panel.getBoundingClientRect().height;panel.style.left=`${Math.max(bounds.left+8,Math.min(anchor.left,bounds.right-width-8))}px`;panel.style.top=`${anchor.bottom+6+height<=bounds.bottom-8?anchor.bottom+6:Math.max(bounds.top+8,anchor.top-height-6)}px`;}
 function render(focus=false){
  const y=cursor.getUTCFullYear(),m=cursor.getUTCMonth();year.value=y;month.value=m;grid.setAttribute('aria-label',`${y}年${m+1}月`);
  grid.replaceChildren();const weekdays=document.createElement('div');weekdays.className='vc-calendar-week';weekdays.role='row';for(const text of ['一','二','三','四','五','六','日']){const cell=document.createElement('span');cell.role='columnheader';cell.textContent=text;weekdays.append(cell);}grid.append(weekdays);
  const start=civil(y,m);start.setUTCDate(1-(start.getUTCDay()+6)%7);const selected=stamp(target.value),current=iso(cursor),now=today();
  for(let row=0;row<6;row++){const week=document.createElement('div');week.className='vc-calendar-week';week.role='row';for(let col=0;col<7;col++){
   const value=new Date(start);value.setUTCDate(start.getUTCDate()+row*7+col);const key=iso(value),cell=document.createElement('div'),button=document.createElement('button');cell.role='gridcell';cell.setAttribute('aria-selected',String(key===selected));button.type='button';button.dataset.calendarDate=key;button.textContent=value.getUTCDate();button.tabIndex=key===current?0:-1;button.setAttribute('aria-label',`${value.getUTCFullYear()}年${value.getUTCMonth()+1}月${value.getUTCDate()}日`);button.classList.toggle('is-outside',value.getUTCMonth()!==m);button.classList.toggle('is-selected',key===selected);button.classList.toggle('is-today',key===now);if(key===now)button.setAttribute('aria-current','date');button.disabled=!allowed(value);button.addEventListener('click',()=>choose(key));cell.append(button);week.append(cell);
  }grid.append(week);}place();if(focus)grid.querySelector('[tabindex="0"]')?.focus({preventScroll:true});
 }
 function choose(value){const input=target;input.value=value;close(true);input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));}
 function open(input){if(target===input){close(true);return;}beforeOpen();close();target=input;cursor=date(stamp(input.value)||today());input.closest('.vc-date').querySelector('button').setAttribute('aria-expanded','true');panel.hidden=false;render(true);}
 for(const input of dialog.querySelectorAll('[data-date]')){
  const trigger=input.closest('.vc-date').querySelector('button');trigger.addEventListener('click',()=>open(input));input.closest('.vc-date').addEventListener('keydown',event=>{if(event.key==='ArrowDown'){event.preventDefault();open(input);}});
  input.addEventListener('change',()=>{const normalized=stamp(input.value);if(normalized)input.value=normalized;});
 }
 for(const nav of panel.querySelectorAll('[data-calendar-nav]'))nav.addEventListener('click',()=>{const next=shiftMonth(cursor,Number(nav.dataset.calendarNav));if(allowed(next)){cursor=next;render();}});
 year.addEventListener('change',()=>{const y=Number(year.value);if(!Number.isInteger(y)||y<1||y>9999){year.value=cursor.getUTCFullYear();return;}cursor=shiftMonth(cursor,(y-cursor.getUTCFullYear())*12);render();});
 month.addEventListener('change',()=>{cursor=shiftMonth(cursor,Number(month.value)-cursor.getUTCMonth());render();});
 panel.querySelector('[data-calendar-clear]').addEventListener('click',()=>choose(''));panel.querySelector('[data-calendar-today]').addEventListener('click',()=>choose(today()));
 panel.addEventListener('keydown',event=>{
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close(true);return;}
  if(!event.target.matches('[data-calendar-date]'))return;
  let next=new Date(cursor);const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[event.key];
  if(delta)next.setUTCDate(next.getUTCDate()+delta);
  else if(event.key==='Home')next.setUTCDate(next.getUTCDate()-(next.getUTCDay()+6)%7);
  else if(event.key==='End')next.setUTCDate(next.getUTCDate()+6-(next.getUTCDay()+6)%7);
  else if(event.key==='PageUp'||event.key==='PageDown')next=shiftMonth(next,(event.key==='PageUp'?-1:1)*(event.shiftKey?12:1));else return;
  event.preventDefault();if(allowed(next)){cursor=next;render(true);}
 });
 dialog.addEventListener('pointerdown',event=>{if(target&&!panel.contains(event.target)&&!target.closest('.vc-date').contains(event.target))close();});
 dialog.addEventListener('focusin',event=>{if(target&&!panel.contains(event.target)&&!target.closest('.vc-date').contains(event.target))close();});
 dialog.addEventListener('cancel',event=>{if(target){event.preventDefault();close(true);}});dialog.addEventListener('close',()=>close());
 dialog.querySelector('.vc-body').addEventListener('scroll',place);dialog.querySelector('.vc-form').addEventListener('scroll',place);const onResize=()=>close();window.addEventListener('resize',onResize);
 return {close,destroy(){close();window.removeEventListener('resize',onResize);},get isOpen(){return !!target;}};
}
