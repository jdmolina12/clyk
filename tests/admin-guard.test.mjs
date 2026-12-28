import test from 'node:test';
import assert from 'node:assert/strict';
import {principalFromRows,requireAdministrator,adminRow} from '../lib/permissions.mjs';
import {allowAction} from '../lib/account-security.mjs';
test('two pinned admins still require verified active admin accounts',t=>{
 const saved=process.env.CLYK_ADMIN_UIDS;
 t.after(()=>{if(saved===undefined)delete process.env.CLYK_ADMIN_UIDS;else process.env.CLYK_ADMIN_UIDS=saved});
 process.env.CLYK_ADMIN_UIDS='uid1,uid2';
 const row=['id','uid1','','','','','','admin','active'];
 const access=(localId,emailVerified=true,record=row)=>requireAdministrator(principalFromRows({localId,emailVerified,confirmedAdmin:true},[[...record.slice(0,1),localId,...record.slice(2)]]));
 for(const uid of ['uid1','uid2'])assert.equal(access(uid),'id');
 assert.throws(()=>access('uid3'));
 assert.throws(()=>access('uid1',false));
 assert.throws(()=>access('uid1',true,[...row.slice(0,7),'user','active']));
 assert.throws(()=>access('uid1',true,[...row.slice(0,8),'disabled']));
 for(const bad of ['', 'uid1,','uid1,uid1','uid1,uid2,uid3'])assert.equal(adminRow(row,bad),false);
});
test('account read limit expires and isolates clients',()=>{
 const read=(ip,time=0)=>allowAction('account_read',ip,'',time).ok;
 for(let i=0;i<180;i++)assert.ok(read('a'));
 assert.equal(read('a'),false);
 assert.ok(read('b'));
 assert.ok(read('a',60000));
});
test('production requires matching Firebase identity and stored administrator',t=>{
 const saved={...process.env};
 t.after(()=>{for(const key of ['VERCEL','CLYK_ADMIN_IDENTITIES']){
  if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key];
 }});
 process.env.VERCEL='1';
 const account=(email,stored=email,role='admin',emailVerified=true)=>principalFromRows(
  {localId:'uid',email,emailVerified,confirmedAdmin:true},[['id','uid','','',stored,'','',role,'active']]);
 const owner='owner@example.invalid',developer='developer@example.invalid';
 delete process.env.CLYK_ADMIN_IDENTITIES;
 assert.equal(account(owner).isAdmin,false);
 for(const invalid of ['{', '{}', JSON.stringify({owner,developer:owner})]){
  process.env.CLYK_ADMIN_IDENTITIES=invalid;
  assert.equal(account(owner).isAdmin,false);
 }
 process.env.CLYK_ADMIN_IDENTITIES=JSON.stringify({owner,developer});
 assert.equal(account(owner.toUpperCase(),owner).adminKind,'owner');
 assert.equal(account(developer).adminKind,'developer');
 for(const p of [account(owner,developer),account('other@example.invalid'),account(owner,owner,'user'),account(owner,owner,'admin',false)]){
  assert.equal(p.role,'user');
  assert.throws(()=>requireAdministrator(p),{status:403});
 }
});
