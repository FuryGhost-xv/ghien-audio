import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHmac} from 'node:crypto';
import {build} from 'esbuild';
import {Miniflare} from 'miniflare';
const secret='a'.repeat(64),url='https://script.google.com/macros/s/test/exec';
const config={provider:'apps-script',gatewayUrl:url,gatewaySecret:secret,siteOrigin:'https://example.invalid'};
await build({stdin:{contents:`import {sendPasswordResetEmail} from './features/accounts/server/reset-mail';export default {async fetch(){try{await sendPasswordResetEmail(${JSON.stringify(config)},'test@example.invalid','https://example.invalid/reset-password#token='+ 'b'.repeat(64));return Response.json({ok:true});}catch(e){return Response.json({ok:false,error:e.message});}}}`,resolveDir:process.cwd(),sourcefile:'mail-runtime-test.ts'},outfile:'outputs/mail-runtime-test.js',bundle:true,format:'esm',platform:'neutral',external:['node:crypto']});
let calls=0,secondRedirect=false;
const mf=new Miniflare({modules:true,script:readFileSync('outputs/mail-runtime-test.js','utf8'),compatibilityDate:'2026-05-01',compatibilityFlags:['nodejs_compat'],outboundService:async request=>{
 calls++;
 if(request.url===url){assert.equal(request.method,'POST');const body=await request.json();assert.equal(body.signature,createHmac('sha256',secret).update(JSON.stringify([body.timestamp,body.nonce,body.email,body.link])).digest('hex'));return new Response(null,{status:302,headers:{location:'https://script.googleusercontent.com/macros/result'}});}
 assert.equal(request.url,'https://script.googleusercontent.com/macros/result');assert.equal(request.method,'GET');assert.equal(await request.text(),'');assert.equal(request.headers.get('authorization'),null);
 return secondRedirect?new Response(null,{status:302,headers:{location:'https://evil.invalid'}}):Response.json({ok:true});
}});
try{assert.equal((await (await mf.dispatchFetch('http://localhost')).json()).ok,true);assert.equal(calls,2);secondRedirect=true;assert.equal((await (await mf.dispatchFetch('http://localhost')).json()).ok,false);assert.equal(calls,4);console.log('PASS actual Workerd runtime: signed Google POST, manual GET confirmation, blocked further redirects. Outbound mocked; no real email sent.');}finally{await mf.dispose();}
