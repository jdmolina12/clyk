import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,generateKeyPairSync} from 'node:crypto';
import {seal,openCopy} from '../lib/backup.mjs';
import {allowAction} from '../lib/account-security.mjs';
import {challenge,validProof} from '../lib/antibot.mjs';
import {solveChallenge} from 'altcha-lib/v1';
import {USER_HEADERS} from '../lib/google-sheets.mjs';
import account from '../api/account.mjs';
import backup from '../api/backup.mjs';


const origin='https://example.invalid',ip='unit-test';
process.env.CLYK_PUBLIC_ORIGIN=origin;
const {default:survey}=await import('../api/encuesta.mjs');
process.env.CLYK_SURVEY_BRIDGE=randomBytes(32).toString('base64url');
process.env.CLYK_SECURITY_KEY=randomBytes(32).toString('base64url');
const response=()=>({headers:{},code:200,status(n){this.code=n;return this},setHeader(k,v){this.headers[k]=v},json(value){this.value=value},end(){}});
async function proof(action){
 const c=await challenge(action,ip);
 const result=await solveChallenge(c.challenge,c.salt,c.algorithm,c.maxnumber).promise;
 return {...c,number:result.number};
}
async function send(fn,body,cookie=""){
 const res=response();
 await fn({headers:{cookie,origin,'content-type':'application/json','x-vercel-forwarded-for':ip},method:'POST',body},res);
 return res;
}
test('encrypted recovery, tamper detection and private cron',async()=>{
 const key=randomBytes(32).toString('base64url'),data={sheets:[{name:'Users'}]};
 const bytes=seal(data,key);
 assert.deepEqual(openCopy(bytes,key),data);
 bytes[34]^=1;
 assert.throws(()=>openCopy(bytes,key));
 const res=response();
 await backup({method:'GET',headers:{}},res);
 assert.equal(res.code,404);
});
test('proof expires by use and is scoped to action and client',async()=>{
 const p=await proof('survey');
 assert.equal(await validProof(p,'login',ip),false);
 assert.equal(await validProof(p,'survey','another'),false);
 assert.equal(await validProof(p,'survey',ip),true);
 assert.equal(await validProof(p,'survey',ip),false);
});
test('survey rejects bots and drops unconsented data',async t=>{
 const body={id:crypto.randomUUID(),version:2,answers:{role:'Actualmente no uso carro',email:'example@example.invalid'}};
 assert.equal((await send(survey,body)).code,400);
 let forwarded;
 t.mock.method(globalThis,'fetch',async(url,options)=>{forwarded=JSON.parse(options.body);return Response.json({ok:true})});
 assert.equal((await send(survey,{...body,proof:await proof('survey')})).code,200);
 assert.deepEqual(forwarded.answers,{role:body.answers.role,consent:false});
});
test('eight logins per 15 minutes per subject, including across client addresses within instance',()=>{
 for(let i=0;i<8;i++)assert.ok(allowAction('login','client'+i,'target',0).ok);
 assert.equal(allowAction('login','other','target',10).ok,false);
 assert.ok(allowAction('login','other','target',900001).ok);
});
test('Firebase and Sheets integration with simulated providers requires MFA before issuing admin cookies',async t=>{
 const owner='owner@example.invalid',developer='developer@example.invalid',uid='dummy';
 process.env.CLYK_ADMIN_IDENTITIES=JSON.stringify({owner,developer});
 process.env.GOOGLE_SHEETS_SPREADSHEET_ID='example';
 process.env.GOOGLE_SERVICE_ACCOUNT_JSON=JSON.stringify({client_email:owner,private_key:generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({format:'pem',type:'pkcs8'})});
 const payload=Buffer.from(JSON.stringify({sub:uid,auth_time:100,exp:Date.now()/1000+3000})).toString('base64url');
 let email=owner,role='admin',passwordCalls=0;
 t.mock.method(globalThis,'fetch',async url=>{
  if(url.includes('signInWithPassword'))passwordCalls++;
  if(url.includes('signInWithPassword'))return Response.json({idToken:'x.'+payload+'.x',localId:uid,refreshToken:'example'});
  if(url.includes('accounts:lookup'))return Response.json({users:[{localId:uid,email,emailVerified:true}]});
  if(url.includes('oauth2.'))return Response.json({access_token:'mock'});
  if(url.includes('/values/'))return Response.json({values:[USER_HEADERS,['id',uid,'','',''+email,'','',role,'active','','true']]});
  if(url.includes('sheets(properties'))return Response.json({sheets:[]});
  throw Error('unexpected provider');
 });
 const login=async(password,extra={})=>send(account,{action:'login',email,password,proof:await proof('login'),...extra});
 const password=crypto.randomUUID();
 assert.equal((await login('short')).code,400);
 const shortOwner=await login('abcdefgh');
 assert.equal(shortOwner.code,400);
 assert.match(shortOwner.value.error,/15 caracteres/);
 assert.equal(shortOwner.headers['Set-Cookie'],undefined);
 passwordCalls=0;
 const start=await login(password);
 assert.equal(start.value.factor.enroll,true);
 const cookies=start.headers['Set-Cookie'];
 assert.equal(cookies.length,1);
 assert.match(cookies[0],/^__Host-clyk-pending=.*Secure; HttpOnly; SameSite=Strict; Max-Age=180$/);
 const pending=cookies[0].split(';')[0];
 const attempt={action:'factor',factor:{issued:start.value.factor.issued,code:'wrong',response:{}}};
 assert.equal((await send(account,attempt)).code,403);
 const denied=await send(account,attempt,pending);
 assert.equal(passwordCalls,1);
 for(let i=1;i<5;i++)assert.equal((await send(account,attempt,pending)).code,403);
 const limited=await send(account,attempt,pending);
 assert.equal(limited.code,429);
 assert.ok(Number(limited.headers['Retry-After'])>0);
 assert.equal(passwordCalls,1);
 assert.equal(denied.code,403);
 assert.equal(denied.headers['Set-Cookie'],undefined);
 email=developer;role='user';
 const developerInvitation=await login('abcdefgh');
 assert.equal(developerInvitation.value.factor.enroll,true);
 assert.match(developerInvitation.headers['Set-Cookie'][0],/^__Host-clyk-pending=/);
 role='admin';
 assert.equal((await login('abcdefgh')).value.factor.enroll,true);
 role='user';
 email='ordinary@example.invalid';
 const normal=await login('abcdefgh');
 assert.equal(normal.value.profile.is_admin,false);
 assert.ok(normal.headers['Set-Cookie'].every(c=>c.includes('Secure; HttpOnly; SameSite=Strict')));
 const cookie=normal.headers['Set-Cookie'].map(c=>c.split(';')[0]).join('; ');
 const check=response();
 await account({method:'GET',headers:{cookie},query:{admin_overview:'1'}},check);
 assert.equal(check.code,403);
});

test('survey panel denies requests without a verified owner session',async()=>{
 const {default:handler}=await import('../api/survey-admin.mjs');
 const res=response();
 await handler({method:'GET',headers:{}},res);
 assert.equal(res.code,403);
});
