import {randomUUID} from 'node:crypto';
import {readRows,appendRows,updateRows,USER_HEADERS} from './google-sheets.mjs';
import {checked,fail} from './availability.mjs';
export const NH=['notification_id','user_id','type','title','message','reference_id','read_at','created_at'];
export async function notify(userId,type,title,message,reference=''){
 if(!userId)return;
 try{await appendRows('Notifications','A1:H1000',[[randomUUID(),userId,type,title,message,reference,'',new Date().toISOString()]]);}catch(e){console.warn('notification_write_failed');}
}
export async function notifyAdmins(type,title,message,reference=''){
 try{const rows=checked(await readRows('Users','A1:N1000'),USER_HEADERS);await Promise.all(rows.filter(r=>r[7]==='admin'&&r[8]==='active').map(r=>notify(r[0],type,title,message,reference)));}catch{console.warn('admin_notification_failed');}
}
export async function notificationsFor(identity,b){
 const users=checked(await readRows('Users','A1:N1000'),USER_HEADERS).filter(r=>r[1]===identity.localId);
 if(users.length!==1||users[0][8]!=='active')throw fail(403,'Acceso no permitido.');
 const owner=users[0][0],rows=checked(await readRows('Notifications','A1:H1000'),NH);
 const owned=rows.map((r,i)=>({r,i:i+2})).filter(x=>x.r[1]===owner);
 if(!b||b.action==='notification_list')return {unread:owned.filter(x=>!x.r[6]).length,notifications:owned.slice(-100).reverse().map(({r})=>({id:r[0],type:r[2],title:r[3],message:r[4],reference_id:r[5],read_at:r[6]||'',created_at:r[7]}))};
 if(b.action!=='notification_read')throw fail(400,'Solicitud inválida.');
 const target=owned.filter(x=>x.r[0]===b.id);if(target.length!==1)throw fail(404,'Notificación no encontrada.');
 if(!target[0].r[6])await updateRows('Notifications','G'+target[0].i,[[new Date().toISOString()]]);
 return {ok:true};
}
