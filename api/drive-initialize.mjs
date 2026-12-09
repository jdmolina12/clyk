import {timingSafeEqual,createHash} from 'node:crypto';
import {initializeFolders,inspectFolders} from '../lib/google-drive.mjs';
import {registerFolders} from '../lib/google-sheets.mjs';
let running=false;
const digest=s=>createHash('sha256').update(s).digest();
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({ok:false});}
 if(process.env.CLYK_ENABLE_SETUP!=='true')return res.status(404).json({ok:false});
 const secret=process.env.CLYK_SETUP_SECRET;
 const auth=req.headers.authorization;
 if(!secret||secret.length<32||typeof auth!=='string'||!timingSafeEqual(digest(auth),digest('Bearer '+secret)))return res.status(403).json({ok:false});
 if(running)return res.status(409).json({ok:false});
 running=true;
 try{
 const folders=await initializeFolders();
 const registered=await registerFolders(folders);
 const ready=(await inspectFolders()).filter(f=>f.ready).length;
 return res.status(ready===6?200:503).json({ok:ready===6,foldersReady:ready,foldersRegistered:registered});
 }catch{return res.status(503).json({ok:false,error:'No se pudo completar la inicialización.'});}
 finally{running=false;}
}
