import {beginFactor,resumeFactor,pendingName,expirePending} from '../lib/pending-login.mjs';
import {stepUp,validActivationCode} from '../lib/passkeys.mjs';
import {validProof} from '../lib/antibot.mjs';
import {yappyFor} from '../lib/yappy.mjs';
import {withCriticalWrite} from '../lib/write-lock.mjs';
import {requirePrincipal} from '../lib/permissions.mjs';
import {financeFor} from '../lib/finance.mjs';
import {bankFor} from '../lib/bank.mjs';
import {adminAccess,accessContext,principalFromRows} from '../lib/permissions.mjs';
import {auditAction,auditList} from '../lib/audit.mjs';
import {notificationsFor} from '../lib/notifications.mjs';
import {adminOverview} from '../lib/admin.mjs';
import {bookingsFor} from '../lib/bookings.mjs';
import {schedulesFor} from '../lib/availability.mjs';
import {servicesFor} from '../lib/services.mjs';
import {businessesFor} from '../lib/businesses.mjs';
import {vehiclesFor} from '../lib/vehicles.mjs';
import {allowAction,clientIp,validJpeg} from '../lib/account-security.mjs';
import {createHmac,timingSafeEqual,createHash} from 'node:crypto';
import {readRows,appendRows,updateRows,USER_HEADERS} from '../lib/google-sheets.mjs';
import {uploadProfilePhoto,readProfilePhoto} from '../lib/google-drive.mjs';
const env=process.env;
const headers=USER_HEADERS;
async function json(url, options={}) {
 const r=await fetch(url,{...options,signal:AbortSignal.timeout(12000)});
 const d=await r.json();
 if(!r.ok) throw Object.assign(new Error('upstream'),{upstream:d.error?.message,status:r.status});
 return d;
}
async function firebase(action,data){
 return json('https://identitytoolkit.googleapis.com/v1/accounts:'+action+'?key='+encodeURIComponent(env.FIREBASE_WEB_API_KEY),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
}
async function verifiedIdentity(req,idToken){
 const u=(await firebase('lookup',{idToken})).users?.[0];
 if(!u?.localId||!u.email||u.disabled)throw Object.assign(new Error('identity'),{status:401});
 const claims=JSON.parse(Buffer.from(idToken.split('.')[1],'base64url').toString());
 if(claims.sub!==u.localId||!Number.isFinite(claims.auth_time))throw Object.assign(new Error('identity'),{status:401});
 const validSince=Number(u.validSince||0);
 if(Number.isFinite(validSince)&&claims.auth_time<validSince)throw Object.assign(new Error('revoked'),{status:401});
 u.confirmedAdmin=req.confirmedAdmin===u.localId;
 return u;
}
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
const refreshName='__Host-clyk-refresh';
function readCookie(req,name){
 const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='));
 try{return raw?decodeURIComponent(raw.slice(name.length+1)):'';}catch{return '';}
}
const tokenDigest=t=>createHash('sha256').update(t).digest('hex');
function sessionSignature(refresh,deadline,remember,digest,admin){
 const key=env.CLYK_SECURITY_KEY;
 if(!key||key.length<40)throw new Error('Missing session signing configuration');
 return createHmac('sha256',key).update('clyk-session-v3\0'+admin+'\0'+refresh+'\0'+deadline+'\0'+(remember?'1':'0')+'\0'+digest).digest('hex');
}
function sessionCookies(res,idToken,refreshToken,remember,deadline,admin=''){
 const remaining=Math.max(0,Math.floor((deadline-Date.now())/1000));
 const attributes='; Path=/; Secure; HttpOnly; SameSite=Strict';
 const cookies=[expirePending,'__Host-clyk='+encodeURIComponent(idToken)+attributes+(remember?'; Max-Age='+Math.min(3500,remaining):''),refreshName+'='+encodeURIComponent(refreshToken)+attributes+(remember?'; Max-Age='+remaining:'')];
 // Keep an absolute session deadline, bound to the browser cookie lifetime.
 cookies.push('__Host-clyk-deadline='+String(deadline)+attributes+(remember?'; Max-Age='+remaining:''));
 cookies.push('__Host-clyk-remember='+(remember?'1':'0')+attributes+(remember?'; Max-Age='+remaining:''));
 cookies.push('__Host-clyk-admin='+encodeURIComponent(admin)+attributes);
 const digest=tokenDigest(idToken);
 cookies.push('__Host-clyk-id-hash='+digest+attributes+(remember?'; Max-Age='+remaining:''));
 cookies.push('__Host-clyk-signature='+sessionSignature(refreshToken,deadline,remember,digest,admin)+attributes+(remember?'; Max-Age='+remaining:''));
 res.setHeader('Set-Cookie',cookies);
}
function clearSession(res){
 res.setHeader('Set-Cookie',[pendingName,'__Host-clyk-admin','__Host-clyk',refreshName,'__Host-clyk-deadline','__Host-clyk-remember','__Host-clyk-signature','__Host-clyk-id-hash'].map(n=>n+'=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0'));
}
async function sessionToken(req,res){
 const admin=readCookie(req,'__Host-clyk-admin');
 const current=readCookie(req,'__Host-clyk');
 const refresh=readCookie(req,refreshName);
 const deadline=Number(readCookie(req,'__Host-clyk-deadline'));
 const remember=readCookie(req,'__Host-clyk-remember')==='1';
 const sig=readCookie(req,'__Host-clyk-signature'),digest=readCookie(req,'__Host-clyk-id-hash'),rememberRaw=readCookie(req,'__Host-clyk-remember');
 if(!refresh||!['0','1'].includes(rememberRaw)||!Number.isSafeInteger(deadline)||deadline<=Date.now()||deadline>Date.now()+(remember?30*86400000:12*3600000)||!/^[a-f0-9]{64}$/.test(sig)||!/^[a-f0-9]{64}$/.test(digest)||!timingSafeEqual(Buffer.from(sig,'hex'),Buffer.from(sessionSignature(refresh,deadline,remember,digest,admin),'hex'))){clearSession(res);return '';}
 req.confirmedAdmin=admin;
 if(current){
 if(tokenDigest(current)!==digest){clearSession(res);return '';}
 try{const claims=JSON.parse(Buffer.from(current.split('.')[1],'base64url').toString());if(Number(claims.exp)*1000>Date.now()+60000)return current;}catch{}
 }
 try{
 const result=await json('https://securetoken.googleapis.com/v1/token?key='+encodeURIComponent(env.FIREBASE_WEB_API_KEY),{method:'POST',body:new URLSearchParams({grant_type:'refresh_token',refresh_token:refresh})});
 if(!result.id_token||!result.refresh_token)throw new Error('refresh response');
 // Non-persistent sessions have a maximum 12-hour deadline.
 sessionCookies(res,result.id_token,result.refresh_token,remember,deadline,admin);
 return result.id_token;
 }catch(e){if(e.status===400||e.status===401||e.status===403){clearSession(res);return '';}throw e;}
}
async function profile(req,idToken,fields,edit=false,photo=null,login=false){
 const u=await verifiedIdentity(req,idToken);
 const rows=await readRows('Users','A1:N1000');
 if(headers.some((h,i)=>rows[0]?.[i]!==h))throw new Error('schema');
 if(rows.slice(1).filter(r=>r[1]===u.localId).length>1)throw new Error('duplicate profile');
 const ix=rows.findIndex((r,i)=>i>0&&r[1]===u.localId);
 let row;
 if(ix<0){
  if(!fields||edit) throw new Error('profile missing');
  const now=new Date().toISOString();
  row=[u.localId,u.localId,fields.first,fields.last,u.email,fields.phone,fields.province,'user','active','',String(!!u.emailVerified),now,now,now];
  await appendRows('Users','A1:N1000',[row]);
 }else{row=rows[ix]; principalFromRows(u,rows.slice(1)); if(edit){if(!fields)throw new Error('fields'); await updateRows('Users','C'+(ix+1)+':G'+(ix+1),[[fields.first,fields.last,row[4],fields.phone,fields.province]]); await updateRows('Users','M'+(ix+1),[[new Date().toISOString()]]); row=[...row]; row[2]=fields.first;row[3]=fields.last;row[5]=fields.phone;row[6]=fields.province;}}
 if(ix>=0&&String(row[10]).toLowerCase()!==String(!!u.emailVerified)){await updateRows('Users','K'+(ix+1),[[String(!!u.emailVerified)]]);}
 if(photo){if(ix<0)throw new Error('profile missing');const id=await uploadProfilePhoto(u.localId,photo);await updateRows('Users','J'+(ix+1),[[id]]);row=[...row];row[9]=id;}
 if(login)req.loginUid=u.localId;
 let kind=(login||u.confirmedAdmin)?adminAccess(row,u):null;
 if(login&&row[7]==='user'&&ix>0&&u.emailVerified===true){
  const candidate=row.slice();
  candidate[7]='admin';
  if(adminAccess(candidate,u)==='developer'&&rows.filter(r=>r[4]?.trim().toLowerCase()===u.email.toLowerCase()).length===1){
   kind='developer';
   req.activation={uid:u.localId,index:ix};
  }
 }
 return {role:kind?'admin':'user',is_admin:!!kind,admin_kind:kind,has_photo:!!row[9],first_name:row[2],last_name:row[3],email:u.email,phone:row[5]||'',province:row[6],email_verified:!!u.emailVerified};
}
async function audited(identity,b,fn){try{await requirePrincipal(identity);const result=await withCriticalWrite(b.action,fn);const logged=await auditAction(identity,b,'success',result?.booking?.id||result?.business?.id||result?.service?.id||result?.vehicle?.id);if(['business_identity_read','bank_admin_read'].includes(b.action)&&!logged)throw Object.assign(Error('No se pudo registrar el acceso. Intenta nuevamente.'),{businessStatus:503});return result;}catch(e){await auditAction(identity,b,'failed');throw e;}}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Cross-Origin-Resource-Policy','same-origin');
 res.setHeader('Referrer-Policy','no-referrer');
 try{
 const origin=env.CLYK_PUBLIC_ORIGIN||'https://clyk-sigma.vercel.app';
 if(req.method==='POST'&&req.headers.origin!==origin)return res.status(403).json({error:'Solicitud no permitida.'});
 if(req.method==='GET'){
 const readLimit=allowAction('account_read',clientIp(req));
 if(!readLimit.ok){
  res.setHeader('Retry-After',String(readLimit.retryAfter));
  return res.status(429).json({error:'Intenta nuevamente en unos momentos.'});
 }
 const session=await sessionToken(req,res);if(!session)return res.status(401).json({error:'Inicia sesión.'});
 const t=session;
 if(req.query?.access==='1')return res.status(200).json(await accessContext(await verifiedIdentity(req,t)));
 if(req.query?.audit==='1')return res.status(200).json(await auditList(await verifiedIdentity(req,t)));
 if(req.query?.notifications==='1')return res.status(200).json(await notificationsFor(await verifiedIdentity(req,t)));
 if(req.query?.admin_overview==='1')return res.status(200).json(await adminOverview(await verifiedIdentity(req,t)));
 if(req.query?.business_image==='1'){const u=await verifiedIdentity(req,t);const d=await businessesFor(u,{action:'business_image_read',id:req.query.id,kind:req.query.kind});res.setHeader('Content-Type','image/jpeg');return res.status(200).send(d.bytes);}
 if(req.query?.business_identity==='1'){const u=await verifiedIdentity(req,t);const b={action:'business_identity_read',id:req.query.id};return res.status(200).json(await audited(u,b,()=>businessesFor(u,b)));}
 if(req.query?.business_admin==='1'){const u=await verifiedIdentity(req,t);return res.status(200).json(await businessesFor(u,{action:'business_admin_list'}));}
 if(req.query?.businesses==='1'){const u=await verifiedIdentity(req,t);return res.status(200).json(await businessesFor(u));}
 if(req.query?.vehicle_photo==='1'){const u=await verifiedIdentity(req,t);const d=await vehiclesFor(u.localId,{action:'vehicles_photo_read',id:req.query.id});res.setHeader('Content-Type','image/jpeg');return res.status(200).send(d.bytes);}
 if(req.query?.vehicles==='1'){const u=await verifiedIdentity(req,t);return res.status(200).json(await vehiclesFor(u.localId));}
 if(req.query?.photo==='1'){
 const u=await verifiedIdentity(req,t);
 const rows=await readRows('Users','A1:N1000');if(headers.some((h,i)=>rows[0]?.[i]!==h))throw new Error('schema');
 const principal=principalFromRows(u,rows.slice(1));
 if(!principal.row[9])return res.status(404).end();
 const bytes=await readProfilePhoto(u.localId,principal.row[9]);res.setHeader('Content-Type','image/jpeg');return res.status(200).send(bytes);
 }
 return res.status(200).json({profile:await profile(req,t)});
 }
 if(req.method!=='POST'){res.setHeader('Allow','GET, POST');return res.status(405).json({error:'Método no permitido.'});}
 if(req.headers['content-type']?.split(';')[0].trim().toLowerCase()!=='application/json'||!req.body||typeof req.body!=='object'||Array.isArray(req.body)||Buffer.byteLength(JSON.stringify(req.body))>1400000)return res.status(400).json({error:'Solicitud inválida.'});
 const b=req.body;
 if(Object.hasOwn(b,"uid")||Object.hasOwn(b,"role")||Object.hasOwn(b,"firebase_uid"))return res.status(400).json({error:"Solicitud inválida."});
 if(!['factor','login','register','reset_password','verify_email','photo','update','logout','vehicles_create','vehicles_update','vehicles_primary','vehicles_remove','vehicles_photo','business_create','business_review','business_edit','business_image','service_list','service_create','service_update','service_status','schedule_list','schedule_save','schedule_remove','booking_list','booking_create','booking_cancel','booking_merchant_list','booking_merchant_status','notification_read','bank_read','bank_submit','bank_admin_read','bank_review','finance_admin_setup','finance_admin_list','finance_list','finance_admin_receive','finance_admin_payout','finance_admin_reconcile','yappy_setup','yappy_list','yappy_create'].includes(b.action))return res.status(400).json({error:'Solicitud inválida.'});
 const finishing=b.action==='factor';
 const pending=finishing?resumeFactor(readCookie(req,pendingName),b.factor?.issued):null;
 if(finishing&&!pending)return res.status(403).json({error:'La verificación caducó. Vuelve a iniciar sesión.'});
 if(!finishing&&b.factor)return res.status(400).json({error:'Actualiza la página antes de continuar.'});
 const subject=finishing?pending.email:['login','register','reset_password'].includes(b.action)?clean(b.email,254).toLowerCase():'';
 const checking=finishing&&b.factor?.check===true;
 const limit=allowAction(checking?'activation':(b.action.startsWith('vehicles_')||b.action.startsWith('business_')||b.action.startsWith('service_')||b.action.startsWith('schedule_')||b.action.startsWith('booking_')||b.action.startsWith('notification_')||b.action.startsWith('bank_')||b.action.startsWith('finance_')||b.action.startsWith('yappy_'))?'update':b.action,clientIp(req),subject);
 if(!limit.ok){res.setHeader('Retry-After',String(limit.retryAfter));return res.status(429).json({error:'Demasiados intentos. Intenta más tarde.'});}
 if(!['photo','business_image','business_create','vehicles_photo'].includes(b.action)&&Buffer.byteLength(JSON.stringify(b))>(finishing?24000:4000))return res.status(400).json({error:'Solicitud inválida.'});
 if(checking){
  if(!pending.enroll||!validActivationCode(pending.kind,b.factor.code))return res.status(403).json({error:'El código no coincide. Usa el código personal de activación de Clyk.'});
  return res.status(200).json({ok:true});
 }
 if(b.action.startsWith('yappy_')){const session=await sessionToken(req,res);if(!session)return res.status(401).json({error:'Inicia sesión.'});const u=await verifiedIdentity(req,session);return res.status(200).json(await audited(u,b,()=>yappyFor(u,b)));}
 if(b.action.startsWith('finance_')){const session=await sessionToken(req,res);if(!session)return res.status(401).json({error:'Inicia sesión.'});const u=await verifiedIdentity(req,session);return res.status(200).json(await audited(u,b,()=>financeFor(u,b)));}
 if(b.action.startsWith('bank_')){const session=await sessionToken(req,res);if(!session)return res.status(401).json({error:'Inicia sesión.'});const u=await verifiedIdentity(req,session);return res.status(200).json(await audited(u,b,()=>bankFor(u,b)));}
 if(b.action==='notification_read'){const session=await sessionToken(req,res);if(!session)return res.status(401).json({error:'Inicia sesión.'});return res.status(200).json(await (async()=>{const identity=await verifiedIdentity(req,session);return audited(identity,b,()=>notificationsFor(identity,b));})());}
 if(b.action.startsWith('booking_')){const session=await sessionToken(req,res);if(!session)return res.status(401).json({error:'Inicia sesión.'});const identity=await verifiedIdentity(req,session);return res.status(200).json(await audited(identity,b,()=>bookingsFor(identity,b)));}
 if(b.action.startsWith('schedule_')){const session=await sessionToken(req,res);if(!session)return res.status(401).json({error:'Inicia sesión.'});const identity=await verifiedIdentity(req,session);return res.status(200).json(await audited(identity,b,()=>schedulesFor(identity,b)));}
 if(b.action.startsWith('service_')){const session=await sessionToken(req,res);if(!session)return res.status(401).json({error:'Inicia sesión.'});const identity=await verifiedIdentity(req,session);return res.status(200).json(await audited(identity,b,()=>servicesFor(identity,b)));}
 if(b.action.startsWith('business_')){const session=await sessionToken(req,res);if(!session)return res.status(401).json({error:'Inicia sesión.'});const u=await verifiedIdentity(req,session);if(b.action==='business_image'){if(typeof b.image!=='string'||b.image.length>1398104||!/^[A-Za-z0-9+/]+={0,2}$/.test(b.image))return res.status(400).json({error:'Imagen inválida.'});b.bytes=Buffer.from(b.image,'base64');if(!validJpeg(b.bytes))return res.status(400).json({error:'Selecciona una imagen JPEG válida.'});}return res.status(200).json(await audited(u,b,()=>businessesFor(u,b)));}
 if(b.action.startsWith('vehicles_')){const session=await sessionToken(req,res);if(!session)return res.status(401).json({error:'Inicia sesión.'});const u=await verifiedIdentity(req,session);if(b.action==='vehicles_photo'){if(typeof b.image!=='string'||b.image.length>1398104||!/^[A-Za-z0-9+/]+={0,2}$/.test(b.image))return res.status(400).json({error:'Imagen inválida.'});b.bytes=Buffer.from(b.image,'base64');if(!validJpeg(b.bytes))return res.status(400).json({error:'Selecciona una imagen JPEG válida.'});}return res.status(200).json(await audited(u,b,()=>vehiclesFor(u.localId,b)));}
 if(['login','register','reset_password'].includes(b.action)&&!await validProof(b.proof,b.action,clientIp(req)))return res.status(400).json({error:'Verifica el formulario e intenta de nuevo.'});
 if(b.action==='reset_password'){
 const email=clean(b.email,254).toLowerCase();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).json({error:'Introduce un correo válido.'});
 try{await firebase('sendOobCode',{requestType:'PASSWORD_RESET',email});}catch(e){
 if(!['EMAIL_NOT_FOUND','USER_NOT_FOUND','USER_DISABLED'].includes(e.upstream))throw e;
 }
 return res.status(200).json({ok:true});
 }
 if(b.action==='verify_email'){
 const session=await sessionToken(req,res);if(!session)return res.status(401).json({error:'Inicia sesión.'});
 const idToken=session;
 const p=await profile(req,idToken);
 if(p.email_verified)return res.status(200).json({ok:true,alreadyVerified:true});
 await firebase('sendOobCode',{requestType:'VERIFY_EMAIL',idToken});
 return res.status(200).json({ok:true});
 }
 if(b.action==='photo'){
 const session=await sessionToken(req,res);if(!session)return res.status(401).json({error:'Inicia sesión.'});
 if(typeof b.image!=='string'||b.image.length>1398104||!/^[A-Za-z0-9+/]+={0,2}$/.test(b.image))return res.status(400).json({error:'Imagen inválida.'});
 const bytes=Buffer.from(b.image,'base64');if(!validJpeg(bytes))return res.status(400).json({error:'Selecciona una imagen JPEG válida.'});
 return res.status(200).json({profile:await audited(await verifiedIdentity(req,session),b,()=>profile(req,session,null,false,bytes))});
 }
 if(b.action==='logout'){clearSession(res);return res.status(200).json({ok:true});}
 if(b.action==='update'){
 const session=await sessionToken(req,res);if(!session)return res.status(401).json({error:'Inicia sesión.'});
 const fields={first:clean(b.first_name,80),last:clean(b.last_name,80),phone:clean(b.phone,30),province:clean(b.province,80)};
 if(!fields.first||!fields.last||!['Bocas del Toro','Chiriquí','Coclé','Colón','Darién','Herrera','Los Santos','Panamá','Panamá Oeste','Veraguas'].includes(fields.province))return res.status(400).json({error:'Completa los datos del perfil.'});
 return res.status(200).json({profile:await audited(await verifiedIdentity(req,session),b,()=>profile(req,session,fields,true))});
 }
 const email=finishing?pending.email:clean(b.email,254).toLowerCase(), password=b.password;
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||(!finishing&&(typeof password!=='string'||Array.from(password).length<8||password.length>128)))return res.status(400).json({error:'Revisa tu correo y contraseña. El mínimo es de 8 caracteres.'});
 if(!['register','login','factor'].includes(b.action))return res.status(400).json({error:'Solicitud inválida.'});
 const fields={first:clean(b.first_name,80),last:clean(b.last_name,80),phone:clean(b.phone,30),province:clean(b.province,80)};
 if(b.action==='register'&&(!fields.first||!fields.last||!['Bocas del Toro','Chiriquí','Coclé','Colón','Darién','Herrera','Los Santos','Panamá','Panamá Oeste','Veraguas'].includes(fields.province)||b.accept!==true))return res.status(400).json({error:'Completa tu nombre y apellido.'});
 if(b.action==='register'){const rows=await readRows('Users','A1:N1');if(headers.some((h,i)=>rows[0]?.[i]!==h))throw new Error('schema');}
 const auth=pending??await firebase(b.action==='register'?'signUp':'signInWithPassword',{email,password,returnSecureToken:true});
 let p;
 try{p=await profile(req,auth.idToken,b.action==='register'?fields:undefined,false,null,true);}catch(e){
 // Preserve identity on ambiguous Sheets failure; manual reconciliation may be required.
 throw e;
 }
 let verificationSent=false;
 if(b.action==='register'&&!p.email_verified){try{await firebase('sendOobCode',{requestType:'VERIFY_EMAIL',idToken:auth.idToken});verificationSent=true;}catch{}}
 if(!auth.refreshToken)throw new Error('Missing refresh token');
 let admin='';
 if(finishing&&!p.is_admin)return res.status(403).json({error:'Acceso no permitido.'});
 if(p.is_admin){
  if((!finishing&&b.action!=='login')||!auth.localId||auth.localId!==req.loginUid||!auth.idToken)return res.status(403).json({error:'Acceso no permitido.'});
  if(!finishing&&p.admin_kind!=='developer'&&Array.from(password).length<15){
   return res.status(400).json({error:'Esta cuenta administrativa requiere al menos 15 caracteres. Usa la opción de recuperación si necesitas cambiar tu contraseña.'});
  }
  const factor=await stepUp({uid:auth.localId,kind:p.admin_kind,email:p.email,origin,answer:b.factor,activation:req.activation});
  if(factor){
   res.setHeader('Set-Cookie',[beginFactor(auth,email.toLowerCase(),factor.issued,p.admin_kind,factor.enroll)]);
   return res.status(200).json({factor});
  }
  admin=auth.localId;
 }
 const remember=!admin&&b.remember===true;
 sessionCookies(res,auth.idToken,auth.refreshToken,remember,Date.now()+(admin?3600000:remember?30*86400000:12*3600000),admin);
 return res.status(200).json({profile:p,verificationSent});
 }catch(e){
 if(e.factorStorage)return res.status(503).json({error:'Clyk no pudo guardar la llave. No crees otra por ahora.'});
 if(e.scheduleStatus)return res.status(e.scheduleStatus).json({error:'No se pudo completar la operación. Revisa los datos y tus permisos.'});
 if(e.serviceStatus)return res.status(e.serviceStatus).json({error:'No se pudo completar la operación. Revisa los datos y tus permisos.'});
 if(e.businessStatus)return res.status(e.businessStatus).json({error:'No se pudo completar la operación. Revisa los datos y tus permisos.'});
 if(e.vehicleStatus)return res.status(e.vehicleStatus).json({error:'No se pudo completar la operación. Revisa los datos y tus permisos.'});
 if(e.status===401){clearSession(res);return res.status(401).json({error:'Tu sesión expiró. Inicia sesión nuevamente.'});}
 if(e.status===403&&req.body?.action==='factor')return res.status(403).json({error:'No pudimos confirmar la llave. Comprueba el código de activación y el dispositivo.'});
 if(e.status===403&&!e.upstream)return res.status(403).json({error:'Acceso no permitido.'});
 if(e.upstream?.startsWith('TOO_MANY_ATTEMPTS_TRY_LATER')||e.status===429)return res.status(429).json({error:'El proveedor de acceso ha pausado los intentos. Espera antes de volver a probar.'});
 const bad=['EMAIL_EXISTS','INVALID_LOGIN_CREDENTIALS','EMAIL_NOT_FOUND','INVALID_PASSWORD','USER_DISABLED','INVALID_ID_TOKEN','TOKEN_EXPIRED'];
 if(['INVALID_ID_TOKEN','TOKEN_EXPIRED'].includes(e.upstream)){clearSession(res);return res.status(401).json({error:'Tu sesión expiró. Inicia sesión nuevamente.'});}
 if(bad.includes(e.upstream))return res.status(req.method==='GET'?401:400).json({error:'No se pudo acceder. Verifica los datos o intenta iniciar sesión.'});
 return res.status(503).json({error:'No pudimos completar la operación. Si estabas creando una cuenta, intenta iniciar sesión antes de repetir el registro.'});
 }
}

export async function ownerSession(req,res){
 const session=await sessionToken(req,res);
 if(!session)return false;
 const identity=await verifiedIdentity(req,session);
 if(!identity.confirmedAdmin)return false;
 const principal=await requirePrincipal(identity,{verified:true});
 return principal.isAdmin&&principal.adminKind==='owner';
}
