import {inspectFolders} from '../lib/google-drive.mjs';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({ok:false});}
 try{
 const folders=await inspectFolders();
 const ok=folders.every(f=>f.ready);
 return res.status(ok?200:503).json({ok,rootAccessible:true,foldersReady:folders.filter(f=>f.ready).length,foldersExpected:folders.length});
 }catch{return res.status(503).json({ok:false,rootAccessible:false});}
}
