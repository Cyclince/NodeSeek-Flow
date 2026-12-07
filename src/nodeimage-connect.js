(() => {
 const field=document.querySelector('#key'),section=document.querySelector('section'),status=document.querySelector('#status'),back=document.querySelector('#back');
 let busy=false,returning=false,done=false;
 async function check(manual=false){if(busy||done)return;busy=true;status.textContent='正在获取授权…';
   try{const reply=await chrome.runtime.sendMessage({type:'nodeimage:'+(manual?'manual':'auto'),ticket:location.hash.slice(1),...(manual?{key:field.value.trim()}:{})});
     if(!reply?.ok)throw Error(reply?.error);done=true;field.value='';section.hidden=true;back.hidden=false;status.textContent=manual?'密钥已保存；上传时验证。请返回原编辑器。':'已获取授权，请返回原编辑器继续上传。';
   }catch(e){const expired=e.message==='expired';section.hidden=expired;status.textContent=expired?'编辑器已切换或连接已过期，请从原编辑器重新开始。':e.message==='key'?'密钥格式不正确，请重新输入。':'未能自动获取 API Key。请在 NodeImage 完成授权后返回，或手动填写密钥。';}finally{busy=false;}
 }
 document.querySelector('#site').onclick=()=>{returning=true;};document.querySelector('#retry').onclick=()=>check();document.querySelector('#save').onclick=()=>check(true);back.onclick=async()=>{if(busy)return;busy=true;try{await chrome.runtime.sendMessage({type:'nodeimage:return',ticket:location.hash.slice(1)});}finally{window.close();}};
 window.addEventListener('focus',()=>{if(returning){returning=false;check();}});check();
})();
