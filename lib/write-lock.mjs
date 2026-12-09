import {acquireCriticalWrite,releaseCriticalWrite} from './google-sheets.mjs';
const critical=new Set(['booking_create','booking_cancel','booking_merchant_status','schedule_save','schedule_remove','service_create','service_update','service_status','business_create','business_review','business_edit','business_image','bank_submit','bank_review','finance_admin_setup','finance_admin_receive','finance_admin_payout','vehicles_create','vehicles_update','vehicles_primary','vehicles_remove']);
export async function withCriticalWrite(action,fn,{acquire=acquireCriticalWrite,release=releaseCriticalWrite}={}){
 if(!critical.has(action))return fn();
 await acquire();
 try{return await fn();}finally{try{await release();}catch{console.error('critical_write_lock_release_failed');}}
}
