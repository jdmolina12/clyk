import {inspectFolders} from '../lib/google-drive.mjs';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET')return res.status(405).json({ok:false});
 try{
  const ok=(await inspectFolders()).every(f=>f.ready);
  return res.status(ok?200:503).json({ok});
 }catch{return res.status(503).json({ok:false});}
}
