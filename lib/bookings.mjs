import {notify} from './notifications.mjs';
import {randomUUID} from 'node:crypto';
import {readRows,appendRows,updateRows,USER_HEADERS} from './google-sheets.mjs';
import {AH,BH,SH,checked,approved,minute,ownerFor,fail} from './availability.mjs';
const KH=['booking_id','user_id','business_id','service_id','vehicle_id','booking_date','booking_time','price','currency','status','payment_status','notes','created_at','updated_at','cancelled_at'];
const VH=['vehicle_id','user_id','brand','model','year','color','plate','vehicle_class','vehicle_use','image_id','created_at','updated_at','status'];
const CH=['category_id','name','slug','description','icon','sort_order','status'];
const fmt=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
const nowLocal=()=>new Date(Date.now()-5*3600000).toISOString();
const locks=new Map();
async function locked(key,fn){const previous=locks.get(key)||Promise.resolve();let release;const next=new Promise(r=>release=r);locks.set(key,next);await previous;try{return await fn();}finally{release();if(locks.get(key)===next)locks.delete(key);}}
function dayOf(date){
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))throw fail(400,'Fecha inválida.');
 const d=new Date(date+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==date)throw fail(400,'Fecha inválida.');
 const today=nowLocal().slice(0,10),last=new Date(Date.now()-5*3600000+60*86400000).toISOString().slice(0,10);
 if(date<today||date>last)throw fail(400,'Selecciona una fecha dentro de los próximos 60 días.');
 return d.getUTCDay();
}
export function calculateSlots(windows,bookings,date,duration){
 const day=dayOf(date),now=nowLocal(),slots=new Set();
 if(!Number.isInteger(duration)||duration<5||duration>1440)return [];
 for(const r of windows){
 if(r[7]!=='active'||Number(r[3])!==day)continue;
 const start=minute(r[4]),end=minute(r[5]),capacity=Number(r[6]);
 if(!Number.isFinite(start)||!Number.isFinite(end)||!Number.isInteger(capacity)||capacity<1)continue;
 for(let t=start;t+duration<=end;t+=15){
 if(date+'T'+fmt(t)<=now.slice(0,16))continue;
 // Existing pending and confirmed requests consume capacity. Duration is snapshotted in notes metadata.
 let peak=0;
 for(let k=t;k<t+duration;k++){
 const count=bookings.filter(b=>['pending','confirmed'].includes(b[9])&&b[5]===date&&minute(b[6])<=k&&minute(b[6])+storedDuration(b,duration)>k).length;
 peak=Math.max(peak,count);
 }
 if(peak<capacity)slots.add(fmt(t));
 }
 }
 return [...slots].sort();
}
function storedDuration(b,fallback){try{const n=JSON.parse(b[11]||'{}').duration;return Number.isInteger(n)&&n>=5&&n<=1440?n:fallback;}catch{return fallback;}}
function notes(b){try{return JSON.parse(b[11]||'{}').text||'';}catch{return b[11]||'';}}
async function data(){
 const [br,s,a,k,c]=await Promise.all([readRows('Businesses','A1:S1000'),readRows('Services','A1:L1000'),readRows('Availability','A1:I1000'),readRows('Bookings','A1:O1000'),readRows('Categories','A1:G1000')]);
 return {businesses:checked(br,BH),services:checked(s,SH),availability:checked(a,AH),bookings:checked(k,KH),categories:checked(c,CH)};
}
function serviceFor(d,id){
 const s=d.services.filter(r=>r[0]===id&&r[9]==='active');
 if(s.length!==1||!d.businesses.some(r=>r[0]===s[0][1]&&approved(r))||!d.categories.some(r=>r[0]===s[0][2]&&r[6]==='active')||s[0][6]!=='USD'||!Number.isFinite(Number(s[0][5]))||Number(s[0][5])<=0)throw fail(404,'Servicio no disponible.');
 return s[0];
}
function slotsFor(d,s,date){return calculateSlots(d.availability.filter(r=>r[1]===s[1]&&r[2]===s[0]),d.bookings.filter(r=>r[2]===s[1]&&r[3]===s[0]),date,Number(s[7]));}
export async function publicSlots(id,date){const d=await data(),s=serviceFor(d,id);return {slots:slotsFor(d,s,date)};}
async function account(identity){
 const rows=checked(await readRows('Users','A1:N1000'),USER_HEADERS).filter(r=>r[1]===identity.localId);
 if(rows.length!==1||rows[0][8]!=='active'||!identity.emailVerified)throw fail(403,'Verifica tu correo y accede a tu cuenta.');
 return rows[0][0];
}
function dto(r,d){return {id:r[0],service_id:r[3],business_id:r[2],vehicle_id:r[4],date:r[5],time:r[6],price:Number(r[7]),currency:r[8],status:r[9],payment_status:r[10],notes:notes(r),service_name:d.services.find(s=>s[0]===r[3])?.[3]||'Servicio',business_name:d.businesses.find(b=>b[0]===r[2])?.[2]||'Comercio'};}
export async function bookingsFor(identity,b){
 const uid=await account(identity);
 if(b.action==='booking_merchant_list'||b.action==='booking_merchant_status'){
 await ownerFor(identity,b.business_id);
 const d=await data(),owned=d.bookings.map((r,i)=>({r,i:i+2})).filter(x=>x.r[2]===b.business_id);
 if(b.action==='booking_merchant_list')return {bookings:owned.map(x=>dto(x.r,d))};
 const matches=owned.filter(x=>x.r[0]===b.id);if(matches.length!==1)throw fail(404,'Reserva no encontrada.');
 const {r,i}=matches[0],transitions={pending:['confirmed','cancelled'],confirmed:['completed','cancelled']};
 if(!transitions[r[9]]?.includes(b.status))throw fail(409,'Cambio de estado no permitido.');
 if(b.status==='confirmed'){
 const s=serviceFor(d,r[3]);
 const withoutSelf={...d,bookings:d.bookings.filter(x=>x[0]!==r[0]&&x[9]==='confirmed')};
 // Confirmations are rechecked against confirmed reservations. Pending requests are not guaranteed.
 if(!slotsFor(withoutSelf,s,r[5]).includes(r[6]))throw fail(409,'El horario ya no tiene capacidad para confirmar esta reserva.');
 }
 const now=new Date().toISOString();await updateRows('Bookings','J'+i,[[b.status]]);await updateRows('Bookings','N'+i+':O'+i,[[now,b.status==='cancelled'?now:'']]);await notify(r[1],'booking_status','Estado de tu reserva','Tu reserva está '+({confirmed:'confirmada',completed:'completada',cancelled:'cancelada'}[b.status])+'.',r[0]);return {ok:true};
 }
 if(b.action==='booking_list'){const d=await data();return {bookings:d.bookings.filter(r=>r[1]===uid).map(r=>dto(r,d))};}
 if(b.action==='booking_cancel'){
 const d=await data(),matches=d.bookings.map((r,i)=>({r,i:i+2})).filter(x=>x.r[0]===b.id&&x.r[1]===uid);
 if(matches.length!==1)throw fail(404,'Reserva no encontrada.');
 const {r,i}=matches[0];if(!['pending','confirmed'].includes(r[9])||r[5]+'T'+r[6]<=nowLocal().slice(0,16))throw fail(409,'No puedes cancelar esta reserva.');
 const now=new Date().toISOString();await updateRows('Bookings','J'+i,[['cancelled']]);await updateRows('Bookings','N'+i+':O'+i,[[now,now]]);await notify(d.businesses.find(x=>x[0]===r[2])?.[1],'booking_cancelled','Reserva cancelada','Un cliente canceló una reserva.',r[0]);return {ok:true};
 }
 if(b.action!=='booking_create')throw fail(400,'Solicitud inválida.');
 if(typeof b.request_id!=='string'||!/^[a-f0-9-]{36}$/i.test(b.request_id))throw fail(400,'Solicitud inválida.');
 return locked(String(b.service_id),async()=>{
 const d=await data(),s=serviceFor(d,b.service_id);
 const existing=d.bookings.filter(r=>r[0]===b.request_id);
 if(existing.length){if(existing.length===1&&existing[0][1]===uid&&existing[0][3]===s[0])return {booking:dto(existing[0],d)};throw fail(409,'Solicitud duplicada.');}
 if(d.bookings.length>=999)throw fail(409,'No hay capacidad para nuevas reservas.');
 const v=checked(await readRows('Vehicles','A1:M1000'),VH).filter(r=>r[0]===b.vehicle_id&&r[1]===uid&&['active','primary'].includes(r[12]));
 if(v.length!==1)throw fail(400,'Selecciona uno de tus vehículos.');
 if(!slotsFor(d,s,b.date).includes(b.time))throw fail(409,'El horario ya no está disponible.');
 if(d.bookings.some(r=>r[1]===uid&&r[3]===s[0]&&r[4]===b.vehicle_id&&r[5]===b.date&&r[6]===b.time&&['pending','confirmed'].includes(r[9])))throw fail(409,'Ya tienes una solicitud para ese horario.');
 const now=new Date().toISOString(),row=[b.request_id,uid,s[1],s[0],v[0][0],b.date,b.time,Number(s[5]).toFixed(2),'USD','pending','unpaid',JSON.stringify({duration:Number(s[7]),text:typeof b.notes==='string'?b.notes.trim().slice(0,300):''}),now,now,''];
 await appendRows('Bookings','A1:O1000',[row]);await notify(d.businesses.find(x=>x[0]===s[1])?.[1],'booking_request','Nueva reserva','Tienes una nueva solicitud de reserva.',row[0]);return {booking:dto(row,d)};
 });
}
