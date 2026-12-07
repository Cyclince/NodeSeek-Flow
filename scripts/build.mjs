import {buildExtension} from './build-extension.mjs';
import {targetArgument} from './extension-target.mjs';
const {dist}=await buildExtension({target:targetArgument()});
console.log('Built '+dist.pathname);
