// Keep the page's opening geometry while allowing its fixed body to resize.
export function lockMessagePage(doc,scroll=[doc.defaultView.scrollX,doc.defaultView.scrollY]){
  const body=doc.body,style=body.style;
  const saved=['position','top','left','width'].map(k=>[k,style.getPropertyValue(k),style.getPropertyPriority(k)]);
  const width=body.getBoundingClientRect().width;
  style.setProperty('position','fixed','important');
  style.setProperty('top',`${-scroll[1]}px`,'important');
  style.setProperty('left',`${-scroll[0]}px`,'important');
  style.setProperty('width','100%','important');
  // Compensate only the scrollbar width lost after locking.

  const inset=body.getBoundingClientRect().width-width;
  style.setProperty('width',inset?`calc(100% - ${inset}px)`:'100%','important');
  let released=false;
  return (restoreScroll=true)=>{
    if(released)return;released=true;
    for(const [k,v,p]of saved)v?style.setProperty(k,v,p):style.removeProperty(k);
    if(restoreScroll)doc.defaultView.scrollTo({left:scroll[0],top:scroll[1],behavior:'instant'});
  };
}
