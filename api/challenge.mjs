import {challenge} from '../lib/antibot.mjs';
import {allowAction,clientIp} from '../lib/account-security.mjs';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 const action=req.query?.action;
 if(req.method!=='GET'||!['register','login','reset_password','survey'].includes(action))return res.status(400).json({ok:false});
 if(!allowAction('challenge',clientIp(req)).ok)return res.status(429).json({ok:false});
 try{return res.json(await challenge(action,clientIp(req)));}
 catch{return res.status(503).json({ok:false});}
}
