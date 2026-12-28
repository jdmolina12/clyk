import {readRows,USER_HEADERS} from './google-sheets.mjs';
export const BUSINESS_HEADERS=['business_id','owner_id','name','description','category_id','province','district','address','latitude','longitude','phone','email','website','logo_image_id','cover_image_id','status','verified','created_at','updated_at'];
export const MEMBER_HEADERS=['member_id','business_id','user_id','role','status','created_at','updated_at'];
export const denied=(message='Acceso no permitido.')=>Object.assign(new Error(message),{status:403});
export function tableRows(rows,headers){if(!Array.isArray(rows)||headers.some((h,i)=>rows[0]?.[i]!==h))throw Error('Schema mismatch');return rows.slice(1);}
const emailKey=value=>typeof value==='string'?value.trim().toLowerCase():'';
function adminIdentity(row){
 const raw=process.env.CLYK_ADMIN_IDENTITIES;
 if(raw===undefined && !process.env.VERCEL && process.env.NODE_ENV!=='production')return 'local';
 try{
  const config=JSON.parse(raw);
  const owner=emailKey(config.owner),developer=emailKey(config.developer);
  if(!owner||!developer||owner===developer)return null;
  const email=emailKey(row[4]);
  return email===owner?'owner':email===developer?'developer':null;
 }catch{return null;}
}
export function adminAccess(row,identity){
 if(!adminRow(row)||identity.localId!==row[1]||identity.emailVerified!==true)return null;
 const kind=adminIdentity(row);
 return kind==='local'||emailKey(identity.email)===emailKey(row[4])?kind:null;
}
export function adminRow(row, config=process.env.CLYK_ADMIN_UIDS){
 if(row[7]!=='admin'||row[8]!=='active'||!row[1]||!adminIdentity(row))return false;
 if(config===undefined)return true;
 const ids=config.split(',').map(id=>id.trim());
 return ids.length===2 && ids.every(id=>id.length>0 && id.length<=128)
   && ids[0]!==ids[1] && ids.includes(row[1]);
}
export function principalFromRows(identity,rows,{verified=false}={}){
 if(!identity?.localId)throw denied();
 const matches=rows.filter(r=>r[1]===identity.localId);
 if(matches.length!==1||!matches[0][0]||matches[0][8]!=='active'||!['user','admin'].includes(matches[0][7]))throw denied();
 const row=matches[0];
 if(rows.filter(r=>r[0]===row[0]).length!==1)throw denied();
 const emailVerified=identity.emailVerified===true;
 if(verified&&!emailVerified)throw denied('Verifica tu correo para continuar.');
 const adminKind=identity.confirmedAdmin===true?adminAccess(row,identity):null;
 return {id:row[0],uid:identity.localId,role:adminKind?'admin':'user',emailVerified,isAdmin:!!adminKind,adminKind,row};
}
export async function requirePrincipal(identity,options){return principalFromRows(identity,tableRows(await readRows('Users','A1:N1000'),USER_HEADERS),options);}
export function requireAdministrator(principal){if(!principal.isAdmin)throw denied('Acceso administrativo no permitido.');return principal.id;}
export const businessApproved=r=>r[15]==='active'&&String(r[16]).toLowerCase()==='true';
export function merchantFromRows(principal,businessId,businesses,members){
 if(!principal.emailVerified||typeof businessId!=='string'||!businessId)throw denied('Comercio no habilitado.');
 const matches=businesses.filter(r=>r[0]===businessId);
 if(matches.length!==1||matches[0][1]!==principal.id||!businessApproved(matches[0]))throw denied('Comercio no habilitado.');
 const links=members.filter(r=>r[1]===businessId&&r[2]===principal.id);
 if(links.length!==1||links[0][3]!=='owner'||links[0][4]!=='active')throw denied('Comercio no habilitado.');
 return matches[0];
}
export async function merchantIds(principal){
 if(!principal.emailVerified)return [];
 const [b,m]=await Promise.all([readRows('Businesses','A1:S1000'),readRows('BusinessMembers','A1:G1000')]);
 const businesses=tableRows(b,BUSINESS_HEADERS),members=tableRows(m,MEMBER_HEADERS);
 return [...new Set(businesses.filter(r=>r[1]===principal.id).map(r=>r[0]))].filter(id=>{try{merchantFromRows(principal,id,businesses,members);return true;}catch(e){if(e.status===403)return false;throw e;}});
}
export async function accessContext(identity){
 const p=await requirePrincipal(identity),ids=await merchantIds(p);
 return {role:p.role,is_admin:p.isAdmin,is_merchant:ids.length>0,merchant_ids:ids,permissions:{personal:true,vehicles:true,request_booking:p.emailVerified,request_business:p.emailVerified,manage_business:ids.length>0,administer:p.isAdmin}};
}
