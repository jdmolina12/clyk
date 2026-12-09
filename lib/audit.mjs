import {randomUUID} from 'node:crypto';
import {readRows,appendRows,USER_HEADERS} from './google-sheets.mjs';
import {checked} from './availability.mjs';
import {requireAdmin} from './admin.mjs';
const headers=['log_id','user_id','action','entity_type','entity_id','result','created_at'];
const actions=new Set(['business_create','business_identity_read','business_review','business_edit','business_image','service_create','service_update','service_status','schedule_save','schedule_remove','booking_create','booking_cancel','booking_merchant_status','vehicles_create','vehicles_update','vehicles_primary','vehicles_remove','vehicles_photo','update','photo','notification_read','bank_read','bank_submit','bank_admin_read','bank_review','finance_admin_setup','finance_admin_receive','finance_admin_payout','finance_admin_reconcile','yappy_setup','yappy_create','demo_admin_save']);
export async function auditAction(identity,body,result,entityId=''){
 if(!identity?.localId||!actions.has(body?.action))return false;
 try{
 const users=checked(await readRows('Users','A1:N1000'),USER_HEADERS).filter(r=>r[1]===identity.localId);
 if(users.length!==1)return false;
 const action=body.action,type=action.includes('_')?action.split('_')[0]:'profile';
 const raw=String(entityId||body.id||body.booking_id||body.business_id||'');
 const id=/^[a-zA-Z0-9_-]{1,100}$/.test(raw)?raw:'';
 await appendRows('AuditLogs','A1:G1000',[[randomUUID(),users[0][0],action,type,id,result,new Date().toISOString()]]);
 return true;
 }catch{console.warn('audit_write_failed');return false;}
}
export async function auditList(identity){
 await requireAdmin(identity);
 const rows=checked(await readRows('AuditLogs','A1:G1000'),headers);
 return {logs:rows.slice(-200).reverse().map(r=>({id:r[0],user_id:r[1],action:r[2],entity_type:r[3],entity_id:r[4],result:r[5],created_at:r[6]}))};
}
