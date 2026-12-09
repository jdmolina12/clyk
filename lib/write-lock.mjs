import {acquireCriticalWrite,releaseCriticalWrite} from './google-sheets.mjs';
const critical=new Set(['booking_create','booking_cancel','booking_merchant_status','schedule_save','schedule_remove','service_create','service_update','service_status','business_create','business_review','business_edit','business_image','bank_submit','bank_review','finance_admin_setup','finance_admin_receive','finance_admin_payout','finance_admin_reconcile','vehicles_create','vehicles_update','vehicles_primary','vehicles_remove','yappy_setup','yappy_create','yappy_ipn']);
export async function withCriticalWrite(action,fn,{acquire=acquireCriticalWrite,release=releaseCriticalWrite}={}){
 if(!critical.has(action))return fn();
 await acquire();
 let safeToRelease=false;
 try{const result=await fn();safeToRelease=true;return result;}
 catch(e){const status=e.businessStatus||e.scheduleStatus||e.serviceStatus||e.vehicleStatus||e.status;safeToRelease=([400,403,404,409].includes(status)||e.businessStatus===503)&&!e.code&&!e.upstream;throw e;}
 finally{if(safeToRelease){try{await release();}catch{console.error('critical_write_lock_release_failed');}}else console.error('critical_write_lock_requires_reconciliation');}
}
