import { describe, expect, it, vi } from 'vitest';
import { healthResponse } from '../../server/health';
import { createDatabase, createBucket } from '../support/storage';
describe('U-HEALTH: dependency readiness with bounded response',()=>{
  it('requires migrated tables and available R2; missing probe object is healthy',async()=>{
    const store=createDatabase(),{bucket}=createBucket();
    try { const response=await healthResponse(()=>({db:store.db,audio:bucket}));expect(response.status).toBe(200);expect(await response.json()).toEqual({status:'ok'});expect(response.headers.get('cache-control')).toBe('no-store'); }
    finally { store.close(); }
  });
  it('returns HEAD with identical readiness status and no body',async()=>{
    const store=createDatabase(),{bucket}=createBucket();
    try{const response=await healthResponse(()=>({db:store.db,audio:bucket}),true);expect(response.status).toBe(200);expect(await response.text()).toBe('');}finally{store.close();}
  });
  it('does not leak binding errors',async()=>{
    const response=await healthResponse(()=>{throw new Error('SECRET_DB_BINDING_FAILURE');});expect(response.status).toBe(503);expect(await response.json()).toEqual({status:'unavailable'});
  });
  it('rejects incomplete migration and R2 failures',async()=>{
    const store=createDatabase(),{bucket}=createBucket();
    try{
      store.sql.exec('DROP TABLE listening_completions');expect((await healthResponse(()=>({db:store.db,audio:bucket}))).status).toBe(503);
      const audio={head:async()=>{throw new Error('secret');}} as unknown as R2Bucket;
      expect((await healthResponse(()=>({db:store.db,audio}))).status).toBe(503);
    }finally{store.close();}
  });
  it('times out after 2500ms without exposing details',async()=>{
    vi.useFakeTimers();const store=createDatabase(),audio={head:()=>new Promise(()=>{})} as unknown as R2Bucket;
    try{const pending=healthResponse(()=>({db:store.db,audio}));await vi.advanceTimersByTimeAsync(2500);const response=await pending;expect(response.status).toBe(503);expect(await response.json()).toEqual({status:'unavailable'});}finally{store.close();}
  });
});
