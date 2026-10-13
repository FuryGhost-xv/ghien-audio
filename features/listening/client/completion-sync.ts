import { scopedDeviceKey } from '../../accounts/client/device-identity';
const key='ghien-audio:completed-pending:v1';
type Completion={novelId:string;chapterId:string;completedAt:string};
let flushing:Promise<void>|null=null;
async function send(item:Completion){
 const response=await fetch('/api/listening/completed',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(item)});
 // A removed/unpublished chapter cannot be counted; do not block later completions.
 if(!response.ok&&![400,404,410].includes(response.status))throw new Error('Completion will retry when online.');
}
function read(storageKey:string):Completion[]{
 try{const value:unknown=JSON.parse(localStorage.getItem(storageKey)||'[]');return Array.isArray(value)?value.filter((v):v is Completion=>typeof v?.novelId==='string'&&typeof v?.chapterId==='string'&&typeof v?.completedAt==='string'):[];}catch{return [];}
}
export function flushCompletions():Promise<void>{
 if(flushing)return flushing;
 const storageKey=scopedDeviceKey(key);
 flushing=(async()=>{
  for(const item of read(storageKey)){
   if(scopedDeviceKey(key)!==storageKey)return;
   await send(item);
   try{localStorage.setItem(storageKey,JSON.stringify(read(storageKey).filter(v=>v.chapterId!==item.chapterId||v.completedAt!==item.completedAt)));}catch{}
  }
 })().finally(()=>{flushing=null;});
 return flushing;
}
export async function recordDeviceCompletion(novelId:string,chapterId:string){
 const item={novelId,chapterId,completedAt:new Date().toISOString()},storageKey=scopedDeviceKey(key);
 try{localStorage.setItem(storageKey,JSON.stringify([item,...read(storageKey).filter(v=>v.chapterId!==chapterId)].slice(0,100)));}
 catch{await send(item);return;}
 await flushCompletions();
}
