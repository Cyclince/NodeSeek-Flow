// A guide after a successful save; dismissing it never reverses the action.
export function appearanceFirstActionHints(doc,{api,accountOf,topLevel=true}){
  const win=doc.defaultView,pending=new Set();let dialog=null,owner=null,enabled=false,epoch=0,route=doc.location.href;
  const current=(account,token)=>enabled&&token===epoch&&accountOf(doc)===account&&doc.documentElement.hasAttribute('data-flow-style');
  function close(){dialog?.close();}
  function sync(on){const next=accountOf(doc);if(!on||next!==owner||route!==doc.location.href){epoch++;close();}route=doc.location.href;owner=next;enabled=!!(on&&topLevel&&next);}
  async function show(kind,account,onView){
    const token=epoch,key=kind+':'+account,path=doc.location.href;
    if(!['blocked','bookmark'].includes(kind)||!current(account,token)||dialog||pending.size)return;
    pending.add(key);
    try{
      const result=await api({type:(kind==='blocked'?'list-filters':'comment-bookmarks')+':hint',account});
      if(!result?.show||!current(account,token)||path!==doc.location.href||dialog)return;
      const d=doc.createElement('dialog'),origin=doc.activeElement;
      d.className='flow-fa-hint';d.dataset.flowOwned='';d.setAttribute('aria-labelledby','flow-fa-title');d.setAttribute('aria-describedby','flow-fa-description');
      d.innerHTML='<header><h2 id="flow-fa-title"></h2><button type="button" class="flow-fa-close" aria-label="关闭提示"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></header><p id="flow-fa-description"></p><footer><button type="button" class="flow-fa-cancel">取消</button><button type="button" class="flow-fa-view">去查看</button></footer>';
      d.querySelector('h2').textContent=kind==='blocked'?'已屏蔽帖子':'已收藏评论';
      d.querySelector('p').textContent=kind==='bookmark'?'可在「个人主页 → 收藏 → 评论」中查看。':account==='guest'?'可在「屏蔽帖子」列表中查看或取消屏蔽。':'可在「个人主页 → 屏蔽帖子」中查看或取消屏蔽。';
      d.querySelector('.flow-fa-close').addEventListener('click',close);
      d.querySelector('.flow-fa-cancel').addEventListener('click',close);
      d.querySelector('.flow-fa-view').addEventListener('click',()=>{const live=current(account,token)&&path===doc.location.href;close();if(live)onView();});
      const escape=e=>{if(e.key==='Escape'&&!e.isComposing&&dialog===d){e.preventDefault();close();}};
      d.addEventListener('close',()=>{d.remove();if(dialog===d)dialog=null;doc.removeEventListener('keydown',escape);if(current(account,token)&&origin?.isConnected&&origin.getClientRects().length)origin.focus({preventScroll:true});},{once:true});
      dialog=d;doc.body.append(d);d.show();d.querySelector('.flow-fa-cancel').focus({preventScroll:true});doc.addEventListener('keydown',escape);
    }catch{/* Saving already succeeded. A missing receipt must not undo it or report save failure. */}
    finally{pending.delete(key);}
  }
  win.addEventListener('popstate',close);win.addEventListener('hashchange',close);
  return {show,sync,reset:()=>sync(false)};
}
