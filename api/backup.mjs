import {surveySnapshot} from '../lib/survey-bridge.mjs';
import {snapshot,readFactor} from '../lib/google-sheets.mjs';
import {storeCopy} from '../lib/google-drive.mjs';
import {seal,openCopy,checksum} from '../lib/backup.mjs';
import {timingSafeEqual} from 'node:crypto';
import {adminRow} from '../lib/permissions.mjs';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 const secret=process.env.CRON_SECRET;
 if(req.method!=='GET'||!secret||secret.length<40||
 !timingSafeEqual(Buffer.from(checksum(req.headers.authorization||'')),Buffer.from(checksum('Bearer '+secret))))return res.status(404).json({ok:false});
 try{
  if(req.headers['x-clyk-check']==='owner-factor'){
   const record=await readFactor('owner');
   return res.json({enrolled:!!record,configured:/^[0-9a-f]{64}$/.test(JSON.parse(process.env.CLYK_ENROLL_HASHES||'{}').owner||'')});
  }
  if(req.headers['x-clyk-check']==='bridge'){
   try{await surveySnapshot();return res.json({ok:true});}catch(e){return res.status(503).json({ok:false,stage:/^survey_http_\d+$/.test(e.code)?e.code:'connection',skew:e.skew});}
  }
  const data=await snapshot();
  try{data.survey=await surveySnapshot();}catch{console.error('survey_backup_failed');}
  const key=process.env.CLYK_BACKUP_KEY;
  const bytes=seal(data,key);
  if(JSON.stringify(openCopy(bytes,key))!==JSON.stringify(data))throw Error();
  const rows=data.sheets.find(s=>s.properties.title==='Users').data[0].rowData.slice(1)
   .map(r=>(r.values||[]).map(c=>Object.values(c.userEnteredValue||{})[0]));
  const admins=rows.filter(row=>adminRow(row));
  const ready=admins.length===2&&new Set(admins.map(r=>r[1])).size===2&&new Set(admins.map(r=>r[4].trim().toLowerCase())).size===2&&admins.every(r=>String(r[10]).toLowerCase()==='true');
  await storeCopy(bytes,checksum(bytes));
  if(!data.survey)return res.status(503).json({ok:false,sheetsSaved:true});
  console.info('backup_verified');
  return res.json({ok:true,adminsReady:ready});
 }catch{console.error('backup_failed');return res.status(503).json({ok:false});}
}
