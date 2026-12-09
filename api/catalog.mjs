import {publicCatalog} from '../lib/services.mjs';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Método no permitido.'});}
 try{return res.status(200).json({services:await publicCatalog()});}catch{return res.status(503).json({error:'Catálogo no disponible.'});}
}
