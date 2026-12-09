import {publicDemo} from '../lib/demo-catalog.mjs';
import {publicSlots} from '../lib/bookings.mjs';
import {publicCatalog} from '../lib/services.mjs';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({error:'Método no permitido.'});}
 try{if(req.query?.demo==='1')return res.status(200).json(await publicDemo());if(req.query?.service_id!==undefined)return res.status(200).json(await publicSlots(req.query.service_id,req.query.date));return res.status(200).json({services:await publicCatalog()});}catch(e){if(e.scheduleStatus)return res.status(e.scheduleStatus).json({error:e.message});return res.status(503).json({error:'Catálogo no disponible.'});}
}
