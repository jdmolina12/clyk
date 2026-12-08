import {readRows,appendRows,updateRows,USER_HEADERS} from '../lib/google-sheets.mjs';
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
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
function cookie(res,token,maxAge=3500){
 res.setHeader('Set-Cookie','__Host-clyk='+encodeURIComponent(token)+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+maxAge);
}
async function profile(idToken,fields,edit=false){
 const u=(await firebase('lookup',{idToken})).users?.[0];
 if(!u?.localId||!u.email||u.disabled)throw new Error('identity');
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
 }else{row=rows[ix]; if(row[8]!=='active')throw new Error('inactive'); if(edit){if(!fields)throw new Error('fields'); await updateRows('Users','C'+(ix+1)+':G'+(ix+1),[[fields.first,fields.last,row[4],fields.phone,fields.province]]); await updateRows('Users','M'+(ix+1),[[new Date().toISOString()]]); row=[...row]; row[2]=fields.first;row[3]=fields.last;row[5]=fields.phone;row[6]=fields.province;}}
 return {first_name:row[2],last_name:row[3],email:u.email,phone:row[5]||'',province:row[6],email_verified:!!u.emailVerified};
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 try{
 const origin=env.CLYK_PUBLIC_ORIGIN||'https://clyk-sigma.vercel.app';
 if(req.method==='POST'&&req.headers.origin!==origin)return res.status(403).json({error:'Solicitud no permitida.'});
 if(req.method==='GET'){
 const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-clyk='));
 if(!raw)return res.status(401).json({error:'Inicia sesión.'});
 return res.status(200).json({profile:await profile(decodeURIComponent(raw.slice('__Host-clyk='.length)))});
 }
 if(req.method!=='POST')return res.status(405).json({error:'Método no permitido.'});
 if(!req.headers['content-type']?.startsWith('application/json')||!req.body||Buffer.byteLength(JSON.stringify(req.body))>4000)return res.status(400).json({error:'Solicitud inválida.'});
 const b=req.body;
 if(b.action==='logout'){cookie(res,'',0);return res.status(200).json({ok:true});}
 if(b.action==='update'){
 const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-clyk='));
 if(!raw)return res.status(401).json({error:'Inicia sesión.'});
 const fields={first:clean(b.first_name,80),last:clean(b.last_name,80),phone:clean(b.phone,30),province:clean(b.province,80)};
 if(!fields.first||!fields.last||!['Bocas del Toro','Chiriquí','Coclé','Colón','Darién','Herrera','Los Santos','Panamá','Panamá Oeste','Veraguas'].includes(fields.province))return res.status(400).json({error:'Completa los datos del perfil.'});
 return res.status(200).json({profile:await profile(decodeURIComponent(raw.slice('__Host-clyk='.length)),fields,true)});
 }
 const email=clean(b.email,254).toLowerCase(), password=b.password;
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof password!=='string'||password.length<8||password.length>128)return res.status(400).json({error:'Revisa tu correo y contraseña (mínimo 8 caracteres).'});
 if(!['register','login'].includes(b.action))return res.status(400).json({error:'Solicitud inválida.'});
 const fields={first:clean(b.first_name,80),last:clean(b.last_name,80),phone:clean(b.phone,30),province:clean(b.province,80)};
 if(b.action==='register'&&(!fields.first||!fields.last||!['Bocas del Toro','Chiriquí','Coclé','Colón','Darién','Herrera','Los Santos','Panamá','Panamá Oeste','Veraguas'].includes(fields.province)||b.accept!==true))return res.status(400).json({error:'Completa tu nombre y apellido.'});
 if(b.action==='register'){const rows=await readRows('Users','A1:N1');if(headers.some((h,i)=>rows[0]?.[i]!==h))throw new Error('schema');}
 const auth=await firebase(b.action==='register'?'signUp':'signInWithPassword',{email,password,returnSecureToken:true});
 let p;
 try{p=await profile(auth.idToken,b.action==='register'?fields:undefined);}catch(e){
 // Preserve identity on ambiguous Sheets failure; manual reconciliation may be required.
 throw e;
 }
 cookie(res,auth.idToken);
 return res.status(200).json({profile:p});
 }catch(e){
 const bad=['EMAIL_EXISTS','INVALID_LOGIN_CREDENTIALS','EMAIL_NOT_FOUND','INVALID_PASSWORD','USER_DISABLED','INVALID_ID_TOKEN','TOKEN_EXPIRED'];
 if(bad.includes(e.upstream))return res.status(req.method==='GET'?401:400).json({error:'No se pudo acceder. Verifica los datos o intenta iniciar sesión.'});
 return res.status(503).json({error:'No pudimos completar la operación. Si estabas creando una cuenta, intenta iniciar sesión antes de repetir el registro.'});
 }
}
