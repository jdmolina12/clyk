import {snapshot} from '../lib/google-sheets.mjs';
import {storeCopy} from '../lib/google-drive.mjs';
import {seal,openCopy,checksum} from '../lib/backup.mjs';
import {timingSafeEqual} from 'node:crypto';
const adminRow=r=>r[7]==='admin'&&r[8]==='active'&&r[1]&&Object.values(JSON.parse(process.env.CLYK_ADMIN_IDENTITIES)).includes(r[4]?.trim().toLowerCase());
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 const secret=process.env.CRON_SECRET;
 if(req.method!=='GET'||!secret||secret.length<40||
 !timingSafeEqual(Buffer.from(checksum(req.headers.authorization||'')),Buffer.from(checksum('Bearer '+secret))))return res.status(404).json({ok:false});
 try{
  const data=await snapshot();
  const key=process.env.CLYK_BACKUP_KEY;
  const bytes=seal(data,key);
  if(JSON.stringify(openCopy(bytes,key))!==JSON.stringify(data))throw Error();
  const rows=data.sheets.find(s=>s.properties.title==='Users').data[0].rowData.slice(1)
   .map(r=>(r.values||[]).map(c=>Object.values(c.userEnteredValue||{})[0]));
  const admins=rows.filter(adminRowWrapper);
  const ready=admins.length===2&&new Set(admins.map(r=>r[1])).size===2&&new Set(admins.map(r=>r[4].trim().toLowerCase())).size===2&&admins.every(r=>String(r[10]).toLowerCase()==='true');
  await storeCopy(bytes,checksum(bytes));
  console.info('backup_verified');
  return res.json({ok:true,adminsReady:ready});
 }catch{console.error('backup_failed');return res.status(503).json({ok:false});}
}
function adminRowWrapper(row){return adminRow(row);}
