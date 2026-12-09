import {randomUUID} from 'node:crypto';
import {readRows,appendRows,updateRows,USER_HEADERS} from './google-sheets.mjs';
export const AH=['availability_id','business_id','service_id','day_of_week','start_time','end_time','capacity','status','updated_at'];
export const BH=['business_id','owner_id','name','description','category_id','province','district','address','latitude','longitude','phone','email','website','logo_image_id','cover_image_id','status','verified','created_at','updated_at'];
export const MH=['member_id','business_id','user_id','role','status','created_at','updated_at'];
export const SH=['service_id','business_id','category_id','name','description','price','currency','duration_minutes','image_id','status','created_at','updated_at'];
export const fail=(status,message)=>Object.assign(new Error(message),{scheduleStatus:status});
export function checked(rows,headers){if(headers.some((h,i)=>rows[0]?.[i]!==h))throw Error('Schema mismatch');return rows.slice(1);}
export const approved=r=>r[15]==='active'&&String(r[16]).toLowerCase()==='true';
export const minute=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)?Number(t.slice(0,2))*60+Number(t.slice(3)):NaN;
export async function ownerFor(identity,businessId){
 const [u,b,m]=await Promise.all([readRows('Users','A1:N1000'),readRows('Businesses','A1:S1000'),readRows('BusinessMembers','A1:G1000')]);
 const users=checked(u,USER_HEADERS).filter(r=>r[1]===identity.localId);
 if(users.length!==1||users[0][8]!=='active'||!identity.emailVerified)throw fail(403,'Acceso no permitido.');
 const owner=users[0][0],business=checked(b,BH).filter(r=>r[0]===businessId&&r[1]===owner&&approved(r)),links=checked(m,MH).filter(r=>r[1]===businessId&&r[2]===owner);
 if(business.length!==1||links.length!==1||links[0][3]!=='owner'||links[0][4]!=='active')throw fail(403,'Comercio no habilitado.');
 return owner;
}
export function validSchedule(b){
 const day=Number(b.day_of_week),start=minute(b.start_time),end=minute(b.end_time),capacity=Number(b.capacity);
 if(!/^[0-6]$/.test(String(b.day_of_week))||!Number.isInteger(day)||!Number.isFinite(start)||!Number.isFinite(end)||end<=start||!Number.isInteger(capacity)||capacity<1||capacity>50)throw fail(400,'Revisa el día, horario y capacidad.');
 return [String(day),b.start_time,b.end_time,String(capacity)];
}
const dto=r=>({id:r[0],service_id:r[2],day_of_week:Number(r[3]),start_time:r[4],end_time:r[5],capacity:Number(r[6]),status:r[7]});
export async function schedulesFor(identity,b){
 await ownerFor(identity,b.business_id);
 const [a,s]=await Promise.all([readRows('Availability','A1:I1000'),readRows('Services','A1:L1000')]);
 const rows=checked(a,AH),services=checked(s,SH).filter(r=>r[1]===b.business_id&&r[9]!=='archived');
 const owned=rows.map((r,i)=>({r,i:i+2})).filter(x=>x.r[1]===b.business_id);
 if(b.action==='schedule_list')return {schedules:owned.filter(x=>x.r[7]!=='archived').map(x=>dto(x.r)),services:services.map(r=>({id:r[0],name:r[3],duration_minutes:Number(r[7])}))};
 const now=new Date().toISOString();
 if(b.action==='schedule_remove'){
 const matches=owned.filter(x=>x.r[0]===b.id&&x.r[7]!=='archived');if(matches.length!==1)throw fail(404,'Horario no encontrado.');
 await updateRows('Availability','H'+matches[0].i+':I'+matches[0].i,[['archived',now]]);return {ok:true};
 }
 if(b.action!=='schedule_save')throw fail(400,'Solicitud inválida.');
 const service=services.filter(r=>r[0]===b.service_id);if(service.length!==1)throw fail(400,'Selecciona un servicio válido.');
 const fields=validSchedule(b);
 if(minute(fields[2])-minute(fields[1])<Number(service[0][7]))throw fail(400,'El horario debe cubrir la duración del servicio.');
 const target=b.id?owned.filter(x=>x.r[0]===b.id&&x.r[7]!=='archived'):[];if(b.id&&target.length!==1)throw fail(404,'Horario no encontrado.');
 if(owned.some(x=>x.r[0]!==b.id&&x.r[7]==='active'&&x.r[2]===b.service_id&&String(x.r[3])===fields[0]&&minute(x.r[4])<minute(fields[2])&&minute(x.r[5])>minute(fields[1])))throw fail(409,'Ya existe un horario que se cruza con este.');
 if(b.id){await updateRows('Availability','C'+target[0].i+':I'+target[0].i,[[b.service_id,...fields,'active',now]]);}
 else{if(rows.length>=999)throw fail(409,'Límite de horarios alcanzado.');await appendRows('Availability','A1:I1000',[[randomUUID(),b.business_id,b.service_id,...fields,'active',now]]);}
 return {ok:true};
}
