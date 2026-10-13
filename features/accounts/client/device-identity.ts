export function scopedDeviceKey(key:string){
 try{const identity=localStorage.getItem('ghien-audio:identity:v1');return identity&&identity!=='guest'?key+':'+identity:key;}catch{return key;}
}
export function selectDeviceIdentity(id:string,importGuest=false){
 try{
  if(importGuest&&id!=='guest'){
   for(const key of ['ghien-audio:progress:v1','ghien-audio:completed-pending:v1']){
    const guest:unknown=JSON.parse(localStorage.getItem(key)||'[]'),saved:unknown=JSON.parse(localStorage.getItem(key+':'+id)||'[]');
    if(Array.isArray(guest)&&Array.isArray(saved)){
     const merged=[...saved,...guest].filter(v=>v&&typeof v==='object').sort((a,b)=>String(b.updatedAt||b.completedAt||'').localeCompare(String(a.updatedAt||a.completedAt||'')));
     const seen=new Set<string>();
     localStorage.setItem(key+':'+id,JSON.stringify(merged.filter(v=>{const item=v.chapter?.id||v.chapterId;if(typeof item!=='string'||seen.has(item))return false;seen.add(item);return true;}).slice(0,100)));
     if(key.includes('completed-pending'))localStorage.removeItem(key);
    }
   }
   const player=localStorage.getItem('ghien-audio:player:v1');if(player&&!localStorage.getItem('ghien-audio:player:v1:'+id))localStorage.setItem('ghien-audio:player:v1:'+id,player);
  }
  localStorage.setItem('ghien-audio:identity:v1',id);
 }catch{}
}
