import {KEYWORD_HIGHLIGHTS_KEY,keywordHighlightsRecord,khScopeValid,khParse,khSameRule,khValidatePalette,khPalette,khExpired,khExpiry} from './keyword-highlights-core.mjs';
export function keywordHighlightsStore(storage,{now=()=>Date.now(),id=()=>crypto.randomUUID()}={}){
 let queue=Promise.resolve();
 async function run(op,scope,message={},current=async()=>true){
  const paletteOp=op==='palette-get'||op==='palette-put';
  if(!paletteOp&&!khScopeValid(scope))throw Error('highlights_sender');
  if(!['get','toggle','add','edit','renew','delete','palette-get','palette-put'].includes(op))throw Error('highlights_operation');
  const state=keywordHighlightsRecord((await storage.get(KEYWORD_HIGHLIGHTS_KEY))[KEYWORD_HIGHLIGHTS_KEY]);
  if(op==='palette-get')return khPalette(state);
  const s=state.scopes[scope]||{enabled:false,enabledRevision:state.revision,rules:[]},result=()=>({revision:state.revision,...s,palette:khPalette(state)});
  if(op==='get')return result();
  const revision=state.revision+1;if(!Number.isSafeInteger(revision))throw Error('highlights_data');
  if(op==='palette-put'){
   if(message.baseRevision!==khPalette(state).revision)throw Error('highlights_conflict');
   state.palette=khValidatePalette(message.colors);state.paletteRevision=revision;
  }else if(op==='toggle'){
   if(typeof message.enabled!=='boolean')throw Error('highlights_data');
   if(message.baseRevision!==s.enabledRevision)throw Error('highlights_conflict');
   s.enabled=message.enabled;s.enabledRevision=revision;
  }else{
   const previous=s.rules.find(r=>r.id===message.id);
   if(op!=='add'&&(!previous||message.baseRevision!==previous.revision))throw Error('highlights_conflict');
   if(op==='delete')s.rules=s.rules.filter(r=>r!==previous);
   else{
    if(op==='edit'&&khExpired(previous,now()))throw Error('highlights_expired');
    if(op==='renew'&&!khExpired(previous,now()))throw Error('highlights_conflict');
    const parsed=khParse(message.value,message.tone,message.caseSensitive),duplicate=s.rules.find(r=>r!==previous&&khSameRule(r,parsed));
    if(duplicate)throw Error(khExpired(duplicate,now())?'highlights_duplicate_expired':'highlights_duplicate');
    if(op==='add'&&s.rules.length>=200)throw Error('highlights_capacity');
    const expiresAt=khExpiry(message.duration??(op==='edit'?'keep':'forever'),message.hours,now(),op==='edit'?previous:null);
    const rule={...previous,id:previous?.id||id(),...parsed,createdAt:previous?.createdAt??now(),revision,expiresAt};
    if(op==='add'){s.rules.unshift(rule);s.enabled=true;s.enabledRevision=revision;}
    else {s.rules=s.rules.map(r=>r===previous?rule:r);if(op==='renew'){s.enabled=true;s.enabledRevision=revision;}}
   }
  }
  state.revision=revision;if(!paletteOp)state.scopes[scope]=s;keywordHighlightsRecord(state);
  if(!await current())throw Error('highlights_sender');
  await storage.set({[KEYWORD_HIGHLIGHTS_KEY]:state});return paletteOp?khPalette(state):result();
 }
 return {dispatch(op,scope,message,current){const job=queue.then(()=>run(op,scope,message,current));queue=job.catch(()=>{});return job;}};
}
