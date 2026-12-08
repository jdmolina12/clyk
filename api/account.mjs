import {createSign} from 'node:crypto';
const env=process.env;
const headers=['user_id','firebase_uid','first_name','last_name','email','phone','province','role','status','profile_image_id','email_verified','created_at','updated_at','last_login'];
async function json(url, options={}) {
 const r=await fetch(url,{...options,signal:AbortSignal.timeout(12000)});
 const d=await r.json();
 if(!r.ok) throw Object.assign(new Error('upstream'),{upstream:d.error?.message,status:r.status});
 return d;
}
async function googleToken(){
 const sa=JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON);
 const now=Math.floor(Date.now()/1000);
 const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const input=enc({alg:'RS256',typ:'JWT'})+'.'+enc({iss:sa.client_email,scope:'https://www.googleapis.com/auth/spreadsheets',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600});
 const assertion=input+'.'+createSign('RSA-SHA256').update(input).sign(sa.private_key,'base64url');
 return (await json('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})})).access_token;
}
async function sheet(token,range,method='GET',body){
 const url='https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(env.GOOGLE_SHEETS_SPREADSHEET_ID)+'/values/'+encodeURIComponent(range)+(method==='PUT'?'?valueInputOption=RAW':'');
 return json(url,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
}
async function firebase(action,data){
 return json('https://identitytoolkit.googleapis.com/v1/accounts:'+action+'?key='+encodeURIComponent(env.FIREBASE_WEB_API_KEY),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
}
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
function cookie(res,token,maxAge=3600){
 res.setHeader('Set-Cookie','__Host-clyk='+encodeURIComponent(token)+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+maxAge);
}
async function profile(idToken,fields){
 const u=(await firebase('lookup',{idToken})).users?.[0];
 if(!u?.localId||!u.email)throw new Error('identity');
 const token=await googleToken();
 const rows=(await sheet(token,'Users!A1:N')).values||[];
 if(headers.some((h,i)=>rows[0]?.[i]!==h))throw new Error('schema');
 const ix=rows.findIndex((r,i)=>i>0&&r[1]===u.localId);
 let row;
 if(ix<0){
  if(!fields) throw new Error('profile missing');
  const now=new Date().toISOString();
  row=[u.localId,u.localId,fields.first,fields.last,u.email,fields.phone,fields.province,'user','active','',String(!!u.emailVerified),now,now,now];
  await json('https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(env.GOOGLE_SHEETS_SPREADSHEET_ID)+'/values/Users!A1:N:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({values:[row]})});
 }else{row=rows[ix]; if(row[8]!=='active')throw new Error('inactive');}
 return {first_name:row[2],last_name:row[3],email:u.email,province:row[6],email_verified:!!u.emailVerified};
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
 return res.status(200).json({profile:await profile(decodeURIComponent(raw.slice(12)))});
 }
 if(req.method!=='POST')return res.status(405).json({error:'Método no permitido.'});
 if(!req.headers['content-type']?.startsWith('application/json')||!req.body||Buffer.byteLength(JSON.stringify(req.body))>4000)return res.status(400).json({error:'Solicitud inválida.'});
 const b=req.body;
 if(b.action==='logout'){cookie(res,'',0);return res.status(200).json({ok:true});}
 const email=clean(b.email,254).toLowerCase(), password=b.password;
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof password!=='string'||password.length<8||password.length>128)return res.status(400).json({error:'Revisa tu correo y contraseña (mínimo 8 caracteres).'});
 if(!['register','login'].includes(b.action))return res.status(400).json({error:'Solicitud inválida.'});
 const fields={first:clean(b.first_name,80),last:clean(b.last_name,80),phone:clean(b.phone,30),province:clean(b.province,80)};
 if(b.action==='register'&&(!fields.first||!fields.last))return res.status(400).json({error:'Completa tu nombre y apellido.'});
 const auth=await firebase(b.action==='register'?'signUp':'signInWithPassword',{email,password,returnSecureToken:true});
 let p;
 try{p=await profile(auth.idToken,b.action==='register'?fields:undefined);}catch(e){
 if(b.action==='register') {try{await firebase('delete',{idToken:auth.idToken});}catch{}}
 throw e;
 }
 cookie(res,auth.idToken);
 return res.status(200).json({profile:p});
 }catch(e){
 const bad=['EMAIL_EXISTS','INVALID_LOGIN_CREDENTIALS','EMAIL_NOT_FOUND','INVALID_PASSWORD','USER_DISABLED','INVALID_ID_TOKEN','TOKEN_EXPIRED'];
 if(bad.includes(e.upstream))return res.status(400).json({error:'No se pudo acceder. Verifica los datos o intenta iniciar sesión.'});
 return res.status(503).json({error:'No pudimos conectar con Clyk. Inténtalo nuevamente.'});
 }
}
