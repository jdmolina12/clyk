import {createCipheriv,createDecipheriv,randomBytes,randomUUID} from 'node:crypto';
import {readRows} from './google-sheets.mjs';
import {requirePrincipal,requireAdministrator,merchantFromRows,tableRows,BUSINESS_HEADERS,MEMBER_HEADERS} from './permissions.mjs';
import {readBankEnvelope,saveBankEnvelope} from './google-drive.mjs';
import {notify,notifyAdmins} from './notifications.mjs';
const fail=(status,message)=>Object.assign(Error(message),{businessStatus:status});
function key(){const k=process.env.CLYK_BANK_KEY||'';if(!/^[a-fA-F0-9]{64}$/.test(k))throw fail(503,'La configuración segura de cuentas bancarias aún no está habilitada.');return Buffer.from(k,'hex');}
export function validateBank(b){
 const clean=(v,n)=>typeof v==='string'&&v.trim().length<=n?v.trim():'';
 const bank=clean(b.bank,100),holder=clean(b.holder,160),account=clean(b.account,40).replace(/[ -]/g,''),type=b.account_type;
 if(!bank||!holder||!['savings','checking'].includes(type)||!/^\d{5,34}$/.test(account)||b.consent!==true)throw fail(400,'Revisa los datos bancarios y confirma tu autorización.');
 return {bank,holder,account,account_type:type};
}
export function encryptBank(id,record){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),iv);cipher.setAAD(Buffer.from('clyk-bank-v1:'+id));const data=Buffer.concat([cipher.update(JSON.stringify(record),'utf8'),cipher.final()]);return Buffer.concat([Buffer.from([1]),iv,cipher.getAuthTag(),data]);}
export function decryptBank(id,bytes){if(bytes.length<30||bytes.length>16384||bytes[0]!==1)throw Error('Invalid bank envelope');const d=createDecipheriv('aes-256-gcm',key(),bytes.subarray(1,13));d.setAAD(Buffer.from('clyk-bank-v1:'+id));d.setAuthTag(bytes.subarray(13,29));return JSON.parse(Buffer.concat([d.update(bytes.subarray(29)),d.final()]).toString('utf8'));}
export async function bankRecord(id){const bytes=await readBankEnvelope(id);return bytes?decryptBank(id,bytes):null;}
const masked=r=>r?{revision:r.revision,bank:r.bank,holder:r.holder,account_type:r.account_type,last4:r.account.slice(-4),status:r.status,updated_at:r.updated_at}:null;
export async function bankFor(identity,b){
 const p=await requirePrincipal(identity,{verified:true});
 const [br,m]=await Promise.all([readRows('Businesses','A1:S1000'),readRows('BusinessMembers','A1:G1000')]);
 const businesses=tableRows(br,BUSINESS_HEADERS),members=tableRows(m,MEMBER_HEADERS),matches=businesses.filter(r=>r[0]===b.business_id);
 const admin=['bank_admin_read','bank_review'].includes(b.action);
 if(admin){requireAdministrator(p);if(matches.length!==1)throw fail(404,'Comercio no encontrado.');}
 else merchantFromRows(p,b.business_id,businesses,members);
 const record=await bankRecord(b.business_id);
 if(b.action==='bank_read')return {bank:masked(record)};
 if(b.action==='bank_admin_read')return {bank:record?{...masked(record),account:record.account}:null};
 if(b.action==='bank_submit'){
 const data=validateBank(b);
 if(record?.status==='pending')throw fail(409,'Ya tienes una cuenta pendiente de revisión.');
 const next={...data,revision:randomUUID(),status:'pending',updated_at:new Date().toISOString(),submitted_by:p.id};
 await saveBankEnvelope(b.business_id,encryptBank(b.business_id,next));
 await notifyAdmins('bank_request','Datos bancarios pendientes','Un comercio solicitó revisar sus datos bancarios.',b.business_id);
 return {bank:masked(next)};
 }
 if(b.action==='bank_review'){
 if(!record||record.status!=='pending'||record.revision!==b.revision||!['approved','rejected'].includes(b.status)||b.reviewed!==true)throw fail(409,'Revisa la versión actual antes de decidir.');
 const next={...record,status:b.status,reviewed_by:p.id,updated_at:new Date().toISOString()};
 await saveBankEnvelope(b.business_id,encryptBank(b.business_id,next));
 await notify(matches[0][1],'bank_status','Datos bancarios revisados',b.status==='approved'?'Tu cuenta bancaria fue aprobada.':'Tu cuenta bancaria requiere corrección.',b.business_id);
 return {bank:masked(next)};
 }
 throw fail(400,'Solicitud inválida.');
}
