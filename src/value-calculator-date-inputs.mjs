// Date separators are text; only the year, month and day segments are editable.
export function installDateInputs(dialog){
 const controls=[];
 for(const value of dialog.querySelectorAll('[data-date]')){
  const group=value.closest('.vc-date'),parts=[...group.querySelectorAll('[data-date-part]')];let published;
  function sync(force=false){if(!force&&value.value===published)return;published=value.value;const values=value.value.split('-');parts.forEach((part,i)=>part.value=values[i]||'');}
  function publish(change=false){const [y,m,d]=parts.map(part=>part.value);published=y&&m&&d?`${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`:'';value.value=published;value.dispatchEvent(new Event(change?'change':'input',{bubbles:true}));}
  function move(index){parts[index]?.focus();parts[index]?.select();}
  parts.forEach((part,index)=>{
   part.addEventListener('input',()=>{part.value=part.value.replace(/\D/g,'').slice(0,index===0?4:2);publish();if(part.value.length===(index===0?4:2)&&index<2)move(index+1);});
   part.addEventListener('focus',()=>part.select());
   part.addEventListener('blur',()=>{if(index>0&&part.value)part.value=part.value.padStart(2,'0');publish();});
   part.addEventListener('keydown',event=>{
    if(event.key==='-'||event.key==='/'){event.preventDefault();if(index<2)move(index+1);}
    else if(event.key==='Backspace'&&part.selectionStart===0&&part.selectionEnd===0&&index>0){event.preventDefault();move(index-1);}
    else if(event.key==='ArrowLeft'&&part.selectionStart===0&&part.selectionEnd===0&&index>0){event.preventDefault();move(index-1);}
    else if(event.key==='ArrowRight'&&part.selectionStart===part.value.length&&part.selectionEnd===part.value.length&&index<2){event.preventDefault();move(index+1);}
   });
   part.addEventListener('paste',event=>{const raw=event.clipboardData?.getData('text').trim()||'',match=raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/)||raw.match(/^(\d{4})(\d{2})(\d{2})$/);if(!match)return;event.preventDefault();parts.forEach((p,i)=>p.value=match[i+1].padStart(i?2:4,'0'));publish(true);move(2);});
  });
  group.addEventListener('focusout',event=>{if(!group.contains(event.relatedTarget))publish(true);});controls.push(sync);sync();
 }
 return {sync(){controls.forEach(sync=>sync());},reset(){controls.forEach(sync=>sync(true));}};
}
