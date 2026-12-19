import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { adminAction } from '../../features/admin/server/admin';
import { createDatabase, createBucket, seedUser, signIn, USER_A, USER_B } from '../support/storage';
import { request, runtime } from '../support/runtime';

let store:ReturnType<typeof createDatabase>,storage:ReturnType<typeof createBucket>;
const path='admin/users/grant-admin';
beforeEach(()=>{store=createDatabase();storage=createBucket();seedUser(store.sql,USER_A,'ADMIN');seedUser(store.sql,USER_B);signIn(store.sql);});
afterEach(()=>store.close());
const grant=(raw:unknown={email:'b@example.invalid'},req=request(path,'POST'))=>adminAction(store.db,storage.bucket,req,path,raw);

describe('I-ADMIN-USERS: authenticated administrator grants',()=>{
  it('normalizes an existing email, preserves account data and audits exactly once',async()=>{
    const before=store.sql.prepare('SELECT * FROM users WHERE id=?').get(USER_B)!;
    const result=await grant({email:' B@EXAMPLE.INVALID '});
    expect(result).toEqual({user:{id:USER_B,email:'b@example.invalid',role:'ADMIN'},message:'Đã cấp quyền quản trị.'});
    expect(store.sql.prepare('SELECT * FROM users WHERE id=?').get(USER_B)).toEqual({...before,role:'ADMIN'});
    expect(store.sql.prepare('SELECT role FROM users WHERE id=?').get(USER_A)?.role).toBe('ADMIN');
    expect(store.sql.prepare('SELECT actor,action,target,details FROM admin_audit').get()).toEqual({actor:USER_A,action:'admin.grant',target:USER_B,details:JSON.stringify({before:'LISTENER',after:'ADMIN'})});
    expect(await grant()).toMatchObject({message:'Tài khoản đã có quyền quản trị.'});
    expect(store.sql.prepare('SELECT COUNT(*) n FROM admin_audit').get()?.n).toBe(1);
  });
  it('requires an existing account and rejects extra or malformed input before writes',async()=>{
    await expect(grant({email:'missing@example.invalid'})).rejects.toMatchObject({status:404});
    for(const raw of [{email:'bad'},{email:'b@example.invalid',actor:USER_B},{email:'b@example.invalid',role:'ADMIN'},{email:'x'.repeat(255)+'@example.invalid'}])await expect(grant(raw)).rejects.toThrow();
    expect(store.sql.prepare('SELECT role FROM users WHERE id=?').get(USER_B)?.role).toBe('LISTENER');
    expect(store.sql.prepare('SELECT COUNT(*) n FROM admin_audit').get()?.n).toBe(0);
    expect(store.sql.prepare('SELECT COUNT(*) n FROM users').get()?.n).toBe(2);
  });
  it('rejects anonymous, listener, cross-origin and non-POST requests',async()=>{
    runtime.cookies.clear();await expect(grant()).rejects.toMatchObject({status:401});
    signIn(store.sql,USER_B);await expect(grant()).rejects.toMatchObject({status:403});
    signIn(store.sql,USER_A);
    await expect(grant(undefined,request(path,'POST',undefined,{origin:'https://evil.invalid'}))).rejects.toMatchObject({status:403});
    await expect(grant(undefined,request(path,'POST',undefined,{'sec-fetch-site':'cross-site'}))).rejects.toMatchObject({status:403});
    await expect(grant(undefined,request(path))).rejects.toMatchObject({status:404});
    expect(store.sql.prepare('SELECT role FROM users WHERE id=?').get(USER_B)?.role).toBe('LISTENER');
    expect(store.sql.prepare('SELECT COUNT(*) n FROM admin_audit').get()?.n).toBe(0);
  });
  it('allows concurrent duplicate grants with a single role transition and audit',async()=>{
    const results=await Promise.all([grant(),grant()]);
    expect(results.every(result=>'user' in result&&result.user?.role==='ADMIN')).toBe(true);
    expect(store.sql.prepare('SELECT role FROM users WHERE id=?').get(USER_B)?.role).toBe('ADMIN');
    expect(store.sql.prepare('SELECT COUNT(*) n FROM admin_audit').get()?.n).toBe(1);
  });
  it('rolls back a role update if the audit insert fails',async()=>{
    store.sql.exec("CREATE TRIGGER reject_grant BEFORE INSERT ON admin_audit WHEN NEW.action='admin.grant' BEGIN SELECT RAISE(ABORT,'QA audit unavailable'); END");
    await expect(grant()).rejects.toThrow('QA audit unavailable');
    expect(store.sql.prepare('SELECT role FROM users WHERE id=?').get(USER_B)?.role).toBe('LISTENER');
    expect(store.sql.prepare('SELECT COUNT(*) n FROM admin_audit').get()?.n).toBe(0);
  });
});
