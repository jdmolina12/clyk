import {checkSchema} from '../lib/google-sheets.mjs';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({ok:false});}
 try{return (await checkSchema())?res.status(200).json({ok:true}):res.status(503).json({ok:false});}
 catch{return res.status(503).json({ok:false});}
}
