import {scrypt,randomBytes,timingSafeEqual} from 'node:crypto';
const derive=(value:string,salt:string)=>new Promise<Buffer>((resolve,reject)=>scrypt(value,salt,32,{N:16384,r:8,p:5,maxmem:32*1024*1024},(error,key)=>error?reject(error):resolve(key)));
export async function hashPassword(value:string){const salt=randomBytes(16).toString('hex');return 'scrypt$16384$8$5$'+salt+'$'+(await derive(value,salt)).toString('hex');}
export async function verifyPassword(value:string,encoded:string){
 const parts=encoded.split('$');if(parts.length!==6||parts.slice(0,4).join('$')!=='scrypt$16384$8$5'||!/^[a-f0-9]{32}$/.test(parts[4])||!/^[a-f0-9]{64}$/.test(parts[5]))return false;
 return timingSafeEqual(await derive(value,parts[4]),Buffer.from(parts[5],'hex'));
}
