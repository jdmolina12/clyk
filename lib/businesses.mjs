import {randomUUID} from 'node:crypto';
import {readRows,appendRows,USER_HEADERS} from './google-sheets.mjs';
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
const dto=r=>({id:r[0],name:r[2],description:r[3],category_id:r[4],province:r[5],district:r[6],address:r[7],phone:r[10],email:r[11],website:r[12],status:r[15],verified:String(r[16]).toLowerCase()==='true'});
export async function businessesFor(identity,b){
 const users=await readRows('Users','A1:N1000');schema(users,USER_HEADERS);
 const owners=users.slice(1).filter(r=>r[1]===identity.localId);
 if(owners.length!==1||owners[0][8]!=='active'||!owners[0][0])throw fail(403,'Acceso no permitido.');
 const owner=owners[0][0];
 const [rows,catRows]=await Promise.all([readRows('Businesses','A1:S1000'),readRows('Categories','A1:G1000')]);schema(rows,businessHeaders);schema(catRows,categoryHeaders);
 const categories=catRows.slice(1).filter(r=>r[6]==='active'&&r[0]&&r[1]).map(r=>({id:r[0],name:r[1]}));
 const owned=rows.slice(1).filter(r=>r[1]===owner);
 if(!b)return {businesses:owned.map(dto),categories,can_register:!!identity.emailVerified};
 if(b.action!=='business_create')throw fail(400,'Solicitud inválida.');
 if(!identity.emailVerified)throw fail(403,'Verifica tu correo antes de registrar un comercio.');
 const fields=validateBusiness(b,categories);
 if(owned.length>=10)throw fail(409,'Has alcanzado el límite de solicitudes.');
 if(owned.some(r=>r[2].toLowerCase()===fields[0].toLowerCase()&&r[5]===fields[3]&&r[6].toLowerCase()===fields[4].toLowerCase()))throw fail(409,'Ya tienes una solicitud para este comercio.');
 const members=await readRows('BusinessMembers','A1:G1000');schema(members,memberHeaders);
 const now=new Date().toISOString(),id=randomUUID();
 const row=[id,owner,...fields,'','','pending','false',now,now];
 await appendRows('Businesses','A1:S1000',[row]);
 // Pending businesses never grant privileged access. Owner is recorded in Businesses.
 // The approval workflow will create or repair the owner membership before granting access.
 return {business:dto(row)};
}
