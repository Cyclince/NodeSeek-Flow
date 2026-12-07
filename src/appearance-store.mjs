import {appearanceSettings,appearancePatch,readAppearance,APPEARANCE_DEFAULTS} from './appearance-core.mjs';
import {recentHistoryClearPatch} from './recent-history-store.mjs';
import {DISCUSSION_KEY,discussionSettings,discussionPatch} from './discussion-settings.mjs';
export class AppearanceStore {
  constructor(storage){this.storage=storage;this.queue=Promise.resolve();}
  dispatch(message){const job=this.queue.then(()=>this.run(message));this.queue=job.catch(()=>{});return job;}
  async run(message){
    if(['discussion:get','discussion:patch'].includes(message?.type)){
      const saved=await this.storage.get(DISCUSSION_KEY),before=discussionSettings(saved?.[DISCUSSION_KEY]);
      if(message.type==='discussion:get')return {settings:before};
      const settings={...before,...discussionPatch(message.patch)},patch={[DISCUSSION_KEY]:{version:2,settings}};let appearance;
      // Only an explicit transition resets signatures, never a read or navigation.
      if(settings.enabled&&!before.enabled){appearance={...await readAppearance(this.storage),showSignatures:false};patch.nseAppearance={version:1,settings:appearance};}
      await this.storage.set(patch);return {settings,appearance};
    }
    if(!['appearance:get','appearance:patch','appearance:reset'].includes(message?.type))throw Error('不支持此操作');
    let settings=await readAppearance(this.storage);
    if(message.type==='appearance:get')return {settings};
    settings=message.type==='appearance:reset'?{...APPEARANCE_DEFAULTS}:appearanceSettings({...settings,...appearancePatch(message.patch)});
    const cleared=message.type==='appearance:patch'&&message.patch.recordRecentHistory===false?await recentHistoryClearPatch(this.storage):{};
    await this.storage.set({nseAppearance:{version:1,settings},...cleared});
    return {settings};
  }
}
