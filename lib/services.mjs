import {principalFromRows,merchantFromRows} from './permissions.mjs';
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
 const p=principalFromRows(identity,users,{verified:true});
 merchantFromRows(p,b.business_id,businesses,members);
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
function coordinates(row) {
 const point = row.slice(8, 10);
 if (point.length !== 2 || point.some(value => value == null || String(value).trim() === '')) return null;
 const [latitude, longitude] = point.map(Number);
 return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? [latitude, longitude] : null;
}

export function catalogEntries(businesses, categories, services) {
 const active = new Map(businesses.filter(approved).map(row => [row[0], row]));
 const cats = new Map(categories.filter(row => row[6] === 'active').map(row => [row[0], row]));
 const listed = new Map(businesses.filter(row => row[15] === 'listed').map(row => [row[0], row]));
 const directory = new Map();
 const bookable = [];

 for (const row of services) {
  const category = cats.get(row[2]);
  if (!category || row[6] !== 'USD') continue;
  const business = active.get(row[1]);
  const price = Number(row[5]);
  if (row[9] === 'active' && business && Number.isFinite(price) && price > 0
      && Number(row[7]) >= 5 && Number(row[7]) <= 1440) {
   bookable.push({...dto(row), category_name: category[1], category_slug: category[2],
    business_name: business[2], province: business[5], district: business[6],
    address: business[7], coordinates: coordinates(business)});
   continue;
  }

  const listing = listed.get(row[1]);
  if (row[9] !== 'listed' || !listing || !row[3]) continue;
  if (!directory.has(listing[0])) {
   directory.set(listing[0], {id: listing[0], name: listing[2], province: listing[5],
    area: listing[6], address: listing[7], coordinates: coordinates(listing),
    phone: String(listing[10] || ''), website: listing[12] || '', services: []});
  }
  directory.get(listing[0]).services.push({id: row[0], name: row[3], category: category[2],
   price: Number.isFinite(price) && price > 0 ? price : null});
 }
 return {services: bookable, directory: [...directory.values()]};
}

export async function publicCatalog() {
 const [businesses, categories, services] = await Promise.all([
  readRows('Businesses', 'A1:S1000', {unformatted: true}),
  readRows('Categories', 'A1:G1000'),
  readRows('Services', 'A1:L1000', {unformatted: true}),
 ]);
 return catalogEntries(checked(businesses, BH), checked(categories, CH), checked(services, SH));
}
