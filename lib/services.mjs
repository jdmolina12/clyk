import {randomUUID} from 'node:crypto';
import {readRows,appendRows,updateRows,USER_HEADERS} from './google-sheets.mjs';
const SH=['service_id','business_id','category_id','name','description','price','currency','duration_minutes','image_id','status','created_at','updated_at'];
const BH=['business_id','owner_id','name','description','category_id','province','district','address','latitude','longitude','phone','email','website','logo_image_id','cover_image_id','status','verified','created_at','updated_at'];
const MH=['member_id','business_id','user_id','role','status','created_at','updated_at'];
const CH=['category_id','name','slug','description','icon','sort_order','status'];
const fail=(status,message)=>Object.assign(new Error(message),{serviceStatus:status});
const clean=(v,n)=>typeof v==='string'&&v.trim().length<=n?v.trim():'';
const checked=(r,h)=>{if(h.some((v,i)=>r[0]?.[i]!==v))throw Error('Schema mismatch');return r.slice(1);};
const approved=r=>r[15]==='active'&&String(r[16]).toLowerCase()==='true';
const dto=r=>({id:r[0],business_id:r[1],category_id:r[2],name:r[3],description:r[4],price:Number(r[5]),currency:r[6],duration_minutes:Number(r[7]),status:r[9]});
export function validateService(b,categories){
 const name=clean(b.name,100),description=clean(b.description,600),category=clean(b.category_id,80),price=String(b.price??''),minutes=Number(b.duration_minutes);
 if(!name||!description||!categories.some(c=>c[0]===category&&c[6]==='active')||!/^\d{1,5}(\.\d{1,2})?$/.test(price)||Number(price)<=0||!Number.isInteger(minutes)||minutes<5||minutes>1440)throw fail(400,'Revisa el nombre, categoría, precio y duración.');
 return [category,name,description,Number(price).toFixed(2),'USD',String(minutes)];
}
export async function servicesFor(identity,b){
 const [u,br,m,c,s]=await Promise.all([readRows('Users','A1:N1000'),readRows('Businesses','A1:S1000'),readRows('BusinessMembers','A1:G1000'),readRows('Categories','A1:G1000'),readRows('Services','A1:L1000')]);
 const users=checked(u,USER_HEADERS),businesses=checked(br,BH),members=checked(m,MH),categories=checked(c,CH),services=checked(s,SH);
 const owners=users.filter(r=>r[1]===identity.localId&&r[8]==='active');
 if(owners.length!==1||!identity.emailVerified)throw fail(403,'Acceso no permitido.');
 const owner=owners[0][0],matches=businesses.filter(r=>r[0]===b.business_id&&r[1]===owner&&approved(r));
 const links=members.filter(r=>r[1]===b.business_id&&r[2]===owner);
 if(matches.length!==1||links.length!==1||links[0][3]!=='owner'||links[0][4]!=='active')throw fail(403,'Comercio no habilitado.');
 const owned=services.map((r,i)=>({r,i:i+2})).filter(x=>x.r[1]===b.business_id&&x.r[9]!=='archived');
 if(b.action==='service_list')return {services:owned.map(x=>dto(x.r)),categories:categories.filter(r=>r[6]==='active').map(r=>({id:r[0],name:r[1]}))};
 const now=new Date().toISOString();
 if(b.action==='service_create'){
 if(owned.length>=100||services.length>=999)throw fail(409,'Límite de servicios alcanzado.');
 const fields=validateService(b,categories),row=[randomUUID(),b.business_id,...fields,'','active',now,now];
 await appendRows('Services','A1:L1000',[row]);return {service:dto(row)};
 }
 const target=owned.filter(x=>x.r[0]===b.id);if(target.length!==1)throw fail(404,'Servicio no encontrado.');
 const {r,i}=target[0];
 if(b.action==='service_update'){await updateRows('Services','C'+i+':H'+i,[validateService(b,categories)]);await updateRows('Services','L'+i,[[now]]);return {ok:true};}
 if(b.action==='service_status'&&['active','inactive','archived'].includes(b.status)){await updateRows('Services','J'+i+':L'+i,[[b.status,r[10],now]]);return {ok:true};}
 throw fail(400,'Solicitud inválida.');
}
export async function publicCatalog(){
 const [br,c,s]=await Promise.all([readRows('Businesses','A1:S1000'),readRows('Categories','A1:G1000'),readRows('Services','A1:L1000')]);
 const businesses=checked(br,BH),categories=checked(c,CH),services=checked(s,SH);
 const active=new Map(businesses.filter(approved).map(r=>[r[0],r]));
 const cats=new Map(categories.filter(r=>r[6]==='active').map(r=>[r[0],r]));
 return services.filter(r=>r[9]==='active'&&active.has(r[1])&&cats.has(r[2])&&r[6]==='USD'&&Number(r[5])>0&&Number.isFinite(Number(r[5]))&&Number(r[7])>=5&&Number(r[7])<=1440).map(r=>{
 const b=active.get(r[1]),c=cats.get(r[2]);return {...dto(r),category_name:c[1],category_slug:c[2],business_name:b[2],province:b[5],district:b[6],address:b[7],coordinates:b[8]!==''&&b[9]!==''&&b[8]!=null&&b[9]!=null&&Number.isFinite(Number(b[8]))&&Number.isFinite(Number(b[9]))&&Math.abs(Number(b[8]))<=90&&Math.abs(Number(b[9]))<=180?[Number(b[8]),Number(b[9])]:null};
 });
}
