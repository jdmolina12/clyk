import {requirePrincipal,requireAdministrator} from './permissions.mjs';
import {readRows,USER_HEADERS} from './google-sheets.mjs';
import {checked,fail} from './availability.mjs';
export async function requireAdmin(identity){
 return requireAdministrator(await requirePrincipal(identity));
}
export async function adminOverview(identity){
 await requireAdmin(identity);
 const [users,businesses,services,bookings,vehicles,schedules]=await Promise.all([readRows('Users','A1:N1000'),readRows('Businesses','A1:S1000'),readRows('Services','A1:L1000'),readRows('Bookings','A1:O1000'),readRows('Vehicles','A1:M1000'),readRows('Availability','A1:I1000')]);
 const rows=x=>x.slice(1).filter(r=>r[0]);
 const counts={users:rows(users).filter(r=>r[8]==='active').length,businesses:rows(businesses).filter(r=>r[15]==='active').length,pending_businesses:rows(businesses).filter(r=>r[15]==='pending').length,services:rows(services).filter(r=>r[9]==='active').length,bookings:rows(bookings).length,pending_bookings:rows(bookings).filter(r=>r[9]==='pending').length,vehicles:rows(vehicles).filter(r=>['active','primary'].includes(r[12])).length,schedules:rows(schedules).filter(r=>r[7]==='active').length};
 return {counts,vehicles:rows(vehicles).map(r=>({id:r[0],user_id:r[1],brand:r[2],model:r[3],year:r[4],status:r[12]})),schedules:rows(schedules).map(r=>({id:r[0],business_id:r[1],service_id:r[2],day_of_week:r[3],start_time:r[4],end_time:r[5],capacity:r[6],status:r[7]})),users:rows(users).map(r=>({id:r[0],name:[r[2],r[3]].filter(Boolean).join(' '),email:r[4],role:r[7],status:r[8]})),businesses:rows(businesses).map(r=>({id:r[0],name:r[2],province:r[5],status:r[15]})),services:rows(services).map(r=>({id:r[0],business_id:r[1],name:r[3],price:Number(r[5]),status:r[9]})),bookings:rows(bookings).map(r=>({id:r[0],business_id:r[2],service_id:r[3],date:r[5],time:r[6],status:r[9],payment_status:r[10],price:Number(r[7])}))};
}
