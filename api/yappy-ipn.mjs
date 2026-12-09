import {config,validIPN,applyYappyIPN} from '../lib/yappy.mjs';
import {withCriticalWrite} from '../lib/write-lock.mjs';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({success:false});}
 try{const c=config();if(!validIPN(req.query,c.domain,c.secret))return res.status(403).json({success:false});return res.status(200).json(await withCriticalWrite('yappy_ipn',()=>applyYappyIPN(req.query)));}
 catch(e){return res.status(e.businessStatus||503).json({success:false});}
}
