import {createHmac,timingSafeEqual,randomBytes} from 'node:crypto';
import {readRows,appendRows,updateRows,sandboxReady,initializeSandbox,SANDBOX_HEADERS} from './google-sheets.mjs';
import {requirePrincipal,requireAdministrator,tableRows} from './permissions.mjs';
import {cents} from './finance.mjs';
const BASE='https://api-comecom-uat.yappycloud.com';
const fail=(status,message)=>Object.assign(Error(message),{businessStatus:status});
const KH=['booking_id','user_id','business_id','service_id','vehicle_id','booking_date','booking_time','price','currency','status','payment_status','notes','created_at','updated_at','cancelled_at'];
export function config(){
 const merchantId=process.env.CLYK_YAPPY_UAT_MERCHANT_ID,domain=process.env.CLYK_YAPPY_UAT_DOMAIN,secret=process.env.CLYK_YAPPY_UAT_SECRET;
 if(process.env.CLYK_YAPPY_UAT_ENABLED!=='true'||!merchantId||!domain||!secret)throw fail(503,'Yappy de pruebas no está habilitado.');
 let origin,registered;try{origin=new URL(process.env.CLYK_PUBLIC_ORIGIN||'https://clyk-sigma.vercel.app');registered=new URL(domain);}catch{throw fail(503,'Revisa el dominio de pruebas.');}
 if(registered.origin!==origin.origin||registered.protocol!=='https:'||registered.username||registered.password||registered.search||registered.hash)throw fail(503,'El dominio de pruebas no coincide.');
 return {merchantId,domain,secret,ipnUrl:origin.origin+'/api/yappy-ipn'};
}
export function validIPN(q,domain,secret){
 if(!q||typeof q.orderId!=='string'||!/^[A-Za-z0-9]{1,15}$/.test(q.orderId)||!['E','R','C','X'].includes(q.status)||q.domain!==domain||typeof q.hash!=='string'||!/^[a-f0-9]{64}$/i.test(q.hash))return false;
 const key=Buffer.from(secret,'base64').toString('utf8').split('.')[0];if(!key)return false;
 const expected=createHmac('sha256',key).update(q.orderId+q.status+q.domain).digest();
 return timingSafeEqual(expected,Buffer.from(q.hash,'hex'));
}
async function post(path,body,token){
 const r=await fetch(BASE+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:token}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('Yappy UAT request failed');
 const d=await r.json();if(!d.body)throw Error('Yappy UAT response unavailable');return d.body;
}
async function registry(){const rows=tableRows(await readRows('PaymentSandbox','A1:I1000'),SANDBOX_HEADERS);const ids=new Set();for(const r of rows){if(!r[4]||ids.has(r[4])||r[7]!=='yappy_uat')throw Error('Invalid sandbox registry');ids.add(r[4]);}return rows;}
export async function yappyFor(identity,b){
 const p=await requirePrincipal(identity,{verified:true});requireAdministrator(p);
 const cfg=config();
 if(b.action==='yappy_setup'){await initializeSandbox();return {ok:true};}
 if(!await sandboxReady())return {ready:false};
 const rows=await registry();
 if(b.action==='yappy_list')return {ready:true,orders:rows.filter(r=>r[1]===p.id).map(r=>({booking_id:r[0],amount_cents:Number(r[2]),order_id:r[4],status:r[6]})),bookings:tableRows(await readRows('Bookings','A1:O1000'),KH).filter(r=>r[1]===p.id&&r[8]==='USD'&&['confirmed','completed'].includes(r[9])).map(r=>({id:r[0],date:r[5],amount_cents:cents(r[7])}))};
 if(b.action!=='yappy_create')throw fail(400,'Solicitud inválida.');
 if(typeof b.phone!=='string'||!/^6\d{7}$/.test(b.phone))throw fail(400,'Introduce un número panameño de pruebas.');
 const matches=tableRows(await readRows('Bookings','A1:O1000'),KH).filter(r=>r[0]===b.booking_id&&r[1]===p.id&&r[8]==='USD'&&['confirmed','completed'].includes(r[9]));
 if(matches.length!==1)throw fail(404,'Selecciona una reserva propia confirmada o completada.');
 if(rows.length>=999||rows.some(r=>r[0]===b.booking_id&&['creating','pending','E'].includes(r[6])))throw fail(409,'Ya existe una orden de prueba activa o ejecutada.');
 const amount=cents(matches[0][7]);if(amount<=0)throw fail(400,'Importe inválido.');
 let auth;try{auth=await post('/payments/validate/merchant',{merchantId:cfg.merchantId,urlDomain:cfg.domain});}catch{throw fail(503,'No se pudo validar el comercio de pruebas.');}
 if(typeof auth.token!=='string'||!auth.token||!Number.isFinite(Number(auth.epochTime)))throw fail(503,'La autorización de pruebas no está disponible.');
 const orderId=randomBytes(7).toString('hex'),now=new Date().toISOString();
 if(rows.some(r=>r[4]===orderId))throw fail(409,'Identificador duplicado.');
 await appendRows('PaymentSandbox','A1:I1000',[[b.booking_id,p.id,String(amount),'USD',orderId,'','creating','yappy_uat',now]]);
 const total=(amount/100).toFixed(2);
 let result;try{result=await post('/payments/payment-wc',{merchantId:cfg.merchantId,orderId,domain:cfg.domain,paymentDate:auth.epochTime,aliasYappy:b.phone,ipnUrl:cfg.ipnUrl,discount:'0.00',taxes:'0.00',subtotal:total,total},auth.token);}catch{throw fail(409,'La orden de prueba necesita conciliación. No vuelvas a crearla hasta revisar su estado.');}
 if(!result.transactionId||typeof result.token!=='string'||typeof result.documentName!=='string')throw fail(409,'La orden de prueba necesita conciliación.');
 const current=await registry(),idx=current.findIndex(r=>r[4]===orderId);if(idx<0)throw Error('Order lost');
 await updateRows('PaymentSandbox','F'+(idx+2)+':I'+(idx+2),[[String(result.transactionId),'pending','yappy_uat',new Date().toISOString()]]);
 return {ready:true,order_id:orderId,transactionId:result.transactionId,token:result.token,documentName:result.documentName};
}
export async function applyYappyIPN(q){
 const cfg=config();if(!validIPN(q,cfg.domain,cfg.secret))throw fail(403,'Firma inválida.');
 const rows=await registry(),matches=rows.map((r,i)=>({r,i:i+2})).filter(x=>x.r[4]===q.orderId);
 if(matches.length!==1)throw fail(404,'Orden no encontrada.');
 const {r,i}=matches[0];
 if(r[6]===q.status||r[6]==='E')return {success:true};
 if(!['creating','pending','R','C','X'].includes(r[6]))throw Error('Invalid order state');
 if(!['creating','pending'].includes(r[6])&&q.status!=='E')return {success:true};
 await updateRows('PaymentSandbox','G'+i+':I'+i,[[q.status,'yappy_uat',new Date().toISOString()]]);
 return {success:true};
}
