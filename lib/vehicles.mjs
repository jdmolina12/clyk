import {uploadVehiclePhoto,readVehiclePhoto} from './google-drive.mjs';
import {principalFromRows} from './permissions.mjs';
import {randomUUID} from 'node:crypto';
import {readRows,appendRows,updateRows,USER_HEADERS} from './google-sheets.mjs';
const headers=['vehicle_id','user_id','brand','model','year','color','plate','vehicle_class','vehicle_use','image_id','created_at','updated_at','status'];
const classes=['hatch','sedan','coupe','suvA','suvB','pickup','motorcycle','atv','van','minibus','coaster','bus','truck','other'];
const fail=(status,message)=>Object.assign(new Error(message),{vehicleStatus:status});
const clean=(v,n)=>typeof v==='string'&&v.trim().length<=n?v.trim():'';
export function validateVehicle(b){
 const brand=clean(b.brand,60),model=clean(b.model,80),color=clean(b.color,40),plate=clean(b.plate,16).toUpperCase(),year=Number(b.year);
 if(!brand||!model||!color||!Number.isInteger(year)||year<1900||year>new Date().getFullYear()+1||!classes.includes(b.vehicle_class)||!['personal','transport'].includes(b.vehicle_use)||!(/^[A-Z0-9 -]{1,16}$/.test(plate)||!plate))throw fail(400,'Revisa los datos del vehículo.');
 return [brand,model,String(year),color,plate,b.vehicle_class,b.vehicle_use];
}
const visible=r=>['active','primary'].includes(r[12]);
const dto=r=>({id:r[0],brand:r[2],model:r[3],year:r[4],color:r[5],plate:r[6],vehicle_class:r[7],vehicle_use:r[8],has_photo:!!r[9],primary:r[12]==='primary'});
export async function vehiclesFor(uid,b){
 const users=await readRows('Users','A1:N1000');
 if(USER_HEADERS.some((h,i)=>users[0]?.[i]!==h))throw Error('Users schema');
 const owner=principalFromRows({localId:uid},users.slice(1)).id;
 const rows=await readRows('Vehicles','A1:M1000');
 if(headers.some((h,i)=>rows[0]?.[i]!==h))throw Error('Vehicles schema');
 const owned=rows.map((r,i)=>({r,i:i+1})).slice(1).filter(x=>x.r[1]===owner&&visible(x.r));
 if(!b||b.action==='vehicles_list')return {vehicles:owned.map(x=>dto(x.r))};
 const now=new Date().toISOString();
 if(b.action==='vehicles_create'){
 if(owned.length>=20)throw fail(409,'Puedes registrar hasta 20 vehículos.');
 const fields=validateVehicle(b);
 if(fields[4]&&owned.some(x=>x.r[6]===fields[4]))throw fail(409,'Ya tienes un vehículo con esa placa.');
 const r=[randomUUID(),owner,...fields,'',now,now,owned.length?'active':'primary'];
 await appendRows('Vehicles','A1:M1000',[r]);return {vehicle:dto(r)};
 }
 const matches=owned.filter(x=>x.r[0]===b.id);
 if(matches.length!==1)throw fail(404,'Vehículo no encontrado.');
 const {r,i}=matches[0];
 if(b.action==='vehicles_photo_read'){if(!r[9])throw fail(404,'Vehículo sin foto.');return {bytes:await readVehiclePhoto(owner,r[0],r[9])};}
 if(b.action==='vehicles_photo'){const id=await uploadVehiclePhoto(owner,r[0],b.bytes);await updateRows('Vehicles','J'+i,[[id]]);await updateRows('Vehicles','L'+i,[[now]]);return {ok:true};}
 if(b.action==='vehicles_update'){
 const fields=validateVehicle(b);
 if(fields[4]&&owned.some(x=>x.r[0]!==r[0]&&x.r[6]===fields[4]))throw fail(409,'Ya tienes un vehículo con esa placa.');
 await updateRows('Vehicles','C'+i+':I'+i,[fields]);await updateRows('Vehicles','L'+i,[[now]]);return {ok:true};
 }
 if(b.action==='vehicles_primary'){
 for(const x of owned.filter(x=>x.r[12]==='primary'&&x.i!==i))await updateRows('Vehicles','M'+x.i,[['active']]);
 await updateRows('Vehicles','L'+i+':M'+i,[[now,'primary']]);return {ok:true};
 }
 if(b.action==='vehicles_remove'){
 await updateRows('Vehicles','L'+i+':M'+i,[[now,'archived']]);if(r[12]==='primary'){const next=owned.find(x=>x.i!==i);if(next)await updateRows('Vehicles','L'+next.i+':M'+next.i,[[now,'primary']]);}return {ok:true};
 }
 throw fail(400,'Solicitud inválida.');
}
