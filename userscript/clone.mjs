// Product storage contains plain records; avoid Firefox sandbox clone wrappers.
export function cloneValue(value,seen=new Map()){
 if(value===null||typeof value!=='object'){
  if(['function','symbol'].includes(typeof value))throw Error('不支持的存储值');
  return value;
 }
 if(seen.has(value))return seen.get(value);
 if(!Array.isArray(value)&&Object.prototype.toString.call(value)!=='[object Object]')throw Error('不支持的存储对象');
 const result=Array.isArray(value)?new Array(value.length):{};seen.set(value,result);
 for(const key of Object.keys(value))Object.defineProperty(result,key,{value:cloneValue(value[key],seen),writable:true,enumerable:true,configurable:true});
 return result;
}
