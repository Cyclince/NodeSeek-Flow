// Share draft rules; persist only through onSave.
import {tagValues} from './user-tags-core.mjs';
import {flowIcon} from './appearance-dom.mjs';
export function userTagsDraft({doc,person,place,make,button,tagIcon,chip,onSave,onCancel,onRetry,errorText}){
 const line=make('span','draft'),tools=make('span','controls'),row=place==='row';
 const s={person,place,line,tools,loaded:false,saving:false,baseRevision:0};
 let draft=[],original=[],sourceFrom=[],field=null,input=null,confirm=null,error='',composing=false;
 const save=button(row?'保存':'保存标签','save',()=>void submit()),cancel=button('取消','cancel',()=>{if(!s.saving)onCancel(s);});
 if(!row)save.prepend(tagIcon());
 tools.append(...(row?[cancel,save]:[save,cancel]));
 const alert=make('span','error');alert.setAttribute('role','alert');
 function message(text){error=text;alert.textContent=text;alert.hidden=!text;input?.setAttribute('aria-invalid',String(!!text));}
 function focus(index=-1){
  (input||line.querySelector('[data-index="'+index+'"].flow-ut-rename')||line.querySelector('.flow-ut-plus,.flow-ut-retry')||line.querySelector('.flow-ut-rename')||cancel).focus({preventScroll:true});
 }
 function finish(){
  if(!field)return true;
  const text=input.value.trim(),i=field.index;
  if(text){const next=[...draft];if(i<0)next.push(text);else next[i]=text;
   try{draft=tagValues(next);if(i<0)sourceFrom.push(null);}catch(e){message(errorText(e.message));input.focus({preventScroll:true});return false;}}
  field=null;message('');return true;
 }
 function open(index){if(!finish())return;field={index,value:index<0?'':draft[index]};paint();input.focus({preventScroll:true});input.select();}
 function stage(){const i=field.index;if(finish()){paint();focus(i<0?draft.length-1:i);}}
 function fieldNode(){
  const box=make('span','field');input=make('input');input.type='text';input.autocomplete='off';input.placeholder='请输入';input.setAttribute('aria-label','标签内容');input.value=field.value;
  confirm=button('','confirm',stage);confirm.append(flowIcon(doc,'tick'));confirm.setAttribute('aria-label','确认');confirm.disabled=!input.value.trim();
  input.addEventListener('input',()=>{field.value=input.value;confirm.disabled=!input.value.trim();message('');});
  input.addEventListener('compositionstart',()=>{composing=true;});input.addEventListener('compositionend',()=>{composing=false;});
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!composing&&!e.isComposing&&e.keyCode!==229){e.preventDefault();e.stopPropagation();stage();}});
  box.append(input,confirm);return box;
 }
 function paint(){
  input=null;confirm=null;composing=false;line.replaceChildren();
  save.disabled=!s.loaded||s.saving;cancel.disabled=s.saving;tools.setAttribute('aria-busy',String(s.saving));
  if(s.loaded){draft.forEach((t,i)=>{
   if(field?.index===i){line.append(fieldNode());return;}
   const token=make('span','slot'),rename=button('','rename',()=>open(i));rename.classList.add('flow-ut-chip');rename.append(...chip(t).childNodes);rename.dataset.index=i;rename.setAttribute('aria-label','修改标签 '+t);
   const remove=button('','remove',()=>{if(!finish())return;draft.splice(i,1);sourceFrom.splice(i,1);paint();focus(Math.min(i,draft.length-1));});
   remove.setAttribute('aria-label','移除标签 '+t);remove.append(flowIcon(doc,'close'));token.append(rename,remove);line.append(token);
  });
  if(draft.length<5){
   // Keep the same wrapping footprint when the add button becomes an input.
   const addSlot=make('span','add-slot');
   if(field?.index===-1)addSlot.append(fieldNode());
   else{const plus=button('+','plus',()=>open(-1));plus.setAttribute('aria-label','新增标签');addSlot.append(plus);}
   line.append(addSlot);
  }
  }else if(error){line.append(button('重新读取','retry',()=>onRetry(s)));}
  line.append(alert);message(error);
  if(s.saving)for(const b of line.querySelectorAll('button,input'))b.disabled=true;
 }
 function escape(e){
  if(e.key!=='Escape'||composing||e.isComposing||e.keyCode===229)return;e.preventDefault();e.stopPropagation();if(s.saving)return;
  if(field){const i=field.index;field=null;error='';paint();focus(i);}else onCancel(s);
 }
 line.addEventListener('keydown',escape);tools.addEventListener('keydown',escape);
 async function submit(){
  if(!s.loaded||s.saving||composing||!finish())return;
  if(JSON.stringify(draft)===JSON.stringify(original)){onCancel(s);return;}
  s.saving=true;paint();
  try{await onSave(s,[...draft],[...sourceFrom]);}catch(e){s.saving=false;error=errorText(e.message);paint();save.focus({preventScroll:true});}
 }
 paint();
 return Object.assign(s,{focus,load(entry){
   if(s.loaded)return;
   const focusStayedInEditor=line.contains(doc.activeElement)||tools.contains(doc.activeElement);
   s.loaded=true;original=[...(entry?.tags||[])];draft=[...original];sourceFrom=[...original];s.baseRevision=entry?.revision||0;
   if(!draft.length)field={index:-1,value:''};
   error='';paint();
   if(focusStayedInEditor)focus();
  },
  readError(){if(!s.loaded){error='标签暂时无法读取，请重试。';paint();}},
  leaveBlank(target,next){if(!field||target!==input||!next||input.value.trim()||line.contains(next)||tools.contains(next))return;field=null;error='';paint();}
 });
}
