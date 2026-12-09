import {validJpeg} from './account-security.mjs';
import {validateApplication,encryptApplication,decryptApplication} from './merchant-identity.mjs';
import {uploadIdentityEnvelope,readIdentityEnvelope} from './google-drive.mjs';
import {principalFromRows,merchantFromRows} from './permissions.mjs';
import {notify,notifyAdmins} from './notifications.mjs';
import {uploadBusinessImage,readBusinessImage} from './google-drive.mjs';
import {randomUUID} from 'node:crypto';
import {readRows,appendRows,updateRows,USER_HEADERS} from './google-sheets.mjs';
const businessHeaders=['business_id','owner_id','name','description','category_id','province','district','address','latitude','longitude','phone','email','website','logo_image_id','cover_image_id','status','verified','created_at','updated_at'];
const memberHeaders=['member_id','business_id','user_id','role','status','created_at','updated_at'];
const categoryHeaders=['category_id','name','slug','description','icon','sort_order','status'];
const provinces=['Bocas del Toro','Chiriquí','Coclé','Colón','Darién','Herrera','Los Santos','Panamá','Panamá Oeste','Veraguas'];
const fail=(status,message)=>Object.assign(new Error(message),{businessStatus:status});
const clean=(v,n)=>typeof v==='string'&&v.trim().length<=n?v.trim():'';
function schema(rows,headers){if(headers.some((h,i)=>rows[0]?.[i]!==h))throw Error('Schema mismatch');}
export function validateBusiness(b,categories){
 const name=clean(b.name,100),description=clean(b.description,1200),category=clean(b.category_id,80),province=clean(b.province,80),district=clean(b.district,100),address=clean(b.address,250),phone=clean(b.phone,30),email=clean(b.email,254).toLowerCase(),website=clean(b.website,250);
 if(!name||!description||!categories.some(x=>x.id===category)||!provinces.includes(province)||!district||!address||!phone||!/^[+0-9 ()-]{7,30}$/.test(phone)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||b.accept!==true)throw fail(400,'Revisa los datos y confirma que puedes representar al comercio.');
 if(website){try{const u=new URL(website);if(u.protocol!=='https:'||u.username||u.password)throw Error();}catch{throw fail(400,'La página web debe ser una URL HTTPS válida.');}}
 return [name,description,category,province,district,address,'','',phone,email,website];
}
const dto=r=>({id:r[0],name:r[2],description:r[3],category_id:r[4],province:r[5],district:r[6],address:r[7],phone:r[10],email:r[11],website:r[12],has_logo:!!r[13],has_cover:!!r[14],status:r[15],verified:String(r[16]).toLowerCase()==='true'});
export async function businessesFor(identity,b){
 const users=await readRows('Users','A1:N1000');schema(users,USER_HEADERS);
 const principal=principalFromRows(identity,users.slice(1));
 const owner=principal.id;
 const [rows,catRows]=await Promise.all([readRows('Businesses','A1:S1000'),readRows('Categories','A1:G1000')]);schema(rows,businessHeaders);schema(catRows,categoryHeaders);
 const categories=catRows.slice(1).filter(r=>r[6]==='active'&&r[0]&&r[1]).map(r=>({id:r[0],name:r[1]}));
 const owned=rows.slice(1).filter(r=>r[1]===owner);
 const isAdmin=principal.isAdmin;
 if(!b){
 const members=await readRows('BusinessMembers','A1:G1000');schema(members,memberHeaders);
 const businesses=owned.map(r=>{let can_manage=false;try{merchantFromRows(principal,r[0],rows.slice(1),members.slice(1));can_manage=true;}catch(e){if(e.status!==403)throw e;}return {...dto(r),can_manage};});
 return {businesses,categories,can_register:principal.emailVerified,is_admin:isAdmin};
 }
 if(b.action==='business_identity_read'){
 if(!isAdmin)throw fail(403,'Acceso no permitido.');
 const matches=rows.slice(1).filter(r=>r[0]===b.id);
 if(matches.length!==1)throw fail(404,'Comercio no encontrado.');
 const bytes=await readIdentityEnvelope(b.id);
 if(!bytes)throw fail(404,'Este comercio no tiene documentación registrada.');
 const doc=decryptApplication(b.id,bytes);
 return {representative:doc.representative,cedula:doc.cedula,ruc:doc.ruc,front:doc.front,back:doc.back};
 }
 if(b.action==='business_admin_list'){
 if(!isAdmin)throw fail(403,'Acceso no permitido.');
 return {businesses:rows.slice(1).filter(r=>r[0]).map(dto)};
 }
 if(['business_review','business_edit','business_image','business_image_read'].includes(b.action)){
 if(!identity.emailVerified)throw fail(403,'Verifica tu correo.');
 if(b.action==='business_review'&&!isAdmin)throw fail(403,'Acceso no permitido.');
 const matches=rows.map((r,i)=>({r,i:i+1})).slice(1).filter(x=>x.r[0]===b.id&&(b.action==='business_review'||x.r[1]===owner));
 if(matches.length!==1)throw fail(404,'Comercio no encontrado.');
 const {r,i}=matches[0],now=new Date().toISOString();
 const members=await readRows('BusinessMembers','A1:G1000');schema(members,memberHeaders);
 const links=members.map((r,i)=>({r,i:i+1})).slice(1).filter(x=>x.r[1]===r[0]&&x.r[2]===r[1]);
 if(links.length>1)throw fail(409,'El comercio requiere revisión administrativa.');
 if(['business_edit','business_image','business_image_read'].includes(b.action)){
 merchantFromRows(principal,r[0],rows.slice(1),members.slice(1));
 if(b.action==='business_image'||b.action==='business_image_read'){
 if(!['logo','cover'].includes(b.kind))throw fail(400,'Tipo de imagen inválido.');
 const column=b.kind==='logo'?13:14;
 if(b.action==='business_image_read'){if(!r[column])throw fail(404,'Imagen no disponible.');return {bytes:await readBusinessImage(r[0],b.kind,r[column])};}
 const id=await uploadBusinessImage(r[0],b.kind,b.bytes);await updateRows('Businesses',(column===13?'N':'O')+i,[[id]]);await updateRows('Businesses','S'+i,[[now]]);return {ok:true};
 }
 const fields=validateBusiness({...b,accept:true},categories);fields[6]=r[8]||'';fields[7]=r[9]||'';
 await updateRows('Businesses','C'+i+':M'+i,[fields]);await updateRows('Businesses','S'+i,[[now]]);return {ok:true};
 }
 const transitions={pending:['active','rejected'],active:['suspended'],suspended:['active'],rejected:['active']};
 if(!transitions[r[15]]?.includes(b.status))throw fail(409,'Cambio de estado no permitido.');
 if(b.status==='active'){
 if(r[15]!=='suspended'){
 if(b.identity_reviewed!==true)throw fail(400,'Confirma la revisión de la cédula antes de aprobar.');
 const bytes=await readIdentityEnvelope(r[0]);if(!bytes)throw fail(409,'El comercio no tiene documentación registrada.');
 const doc=decryptApplication(r[0],bytes);if(!doc.front||!doc.back||!doc.cedula||!doc.representative)throw fail(409,'Documentación incompleta.');
 }
 if(!users.slice(1).some(u=>u[0]===r[1]&&u[8]==='active'))throw fail(409,'El propietario no está activo.');
 if(links.length){await updateRows('BusinessMembers','D'+links[0].i+':G'+links[0].i,[['owner','active',links[0].r[5]||now,now]]);}
 else await appendRows('BusinessMembers','A1:G1000',[[randomUUID(),r[0],r[1],'owner','active',now,now]]);
 await updateRows('Businesses','P'+i+':S'+i,[['active','true',r[17],now]]);
 }else{
 await updateRows('Businesses','P'+i+':S'+i,[[b.status,'false',r[17],now]]);
 if(links.length)await updateRows('BusinessMembers','E'+links[0].i,[['inactive']]);
 }
 await notify(r[1],'business_status','Estado de tu comercio','Tu comercio '+r[2]+' ahora está '+({active:'aprobado',rejected:'rechazado',suspended:'suspendido'}[b.status]||b.status)+'.',r[0]);
 return {ok:true};
 }
 if(b.action!=='business_create')throw fail(400,'Solicitud inválida.');
 if(!identity.emailVerified)throw fail(403,'Verifica tu correo antes de registrar un comercio.');
 const fields=validateBusiness(b,categories);
 const doc=validateApplication(b);let logo=null;if(b.logo){if(typeof b.logo!=='string'||b.logo.length>300000||!/^[A-Za-z0-9+/]+={0,2}$/.test(b.logo))throw fail(400,'Logo inválido.');logo=Buffer.from(b.logo,'base64');if(!validJpeg(logo))throw fail(400,'Logo inválido.');}fields[6]=String(doc.latitude);fields[7]=String(doc.longitude);
 if(owned.length>=10)throw fail(409,'Has alcanzado el límite de solicitudes.');
 if(owned.some(r=>r[2].toLowerCase()===fields[0].toLowerCase()&&r[5]===fields[3]&&r[6].toLowerCase()===fields[4].toLowerCase()))throw fail(409,'Ya tienes una solicitud para este comercio.');
 const members=await readRows('BusinessMembers','A1:G1000');schema(members,memberHeaders);
 const now=new Date().toISOString(),id=randomUUID();
 const row=[id,owner,...fields,'','','pending','false',now,now];
 await uploadIdentityEnvelope(id,encryptApplication(id,{...doc,consent_at:now}));
 if(logo)row[13]=await uploadBusinessImage(id,'logo',logo);
 await appendRows('Businesses','A1:S1000',[row]);
 await notifyAdmins('business_request','Nueva solicitud comercial','Hay una solicitud de '+fields[0]+' pendiente de revisión.',id);
 // Pending businesses never grant privileged access. Owner is recorded in Businesses.
 // The approval workflow will create or repair the owner membership before granting access.
 return {business:dto(row)};
}
