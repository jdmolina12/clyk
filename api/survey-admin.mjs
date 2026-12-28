import {ownerSession} from './account.mjs';
import {surveyRequest} from '../lib/survey-bridge.mjs';
import {allowAction,clientIp} from '../lib/account-security.mjs';
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Cross-Origin-Resource-Policy','same-origin');
 const deny=()=>res.status(403).json({error:'Acceso reservado.'});
 if(!['GET','PUT'].includes(req.method))return deny();
 if(req.method==='PUT' && req.query?.kind==='local')return deny();
 if(!allowAction(req.method==='GET'?'account_read':'update',clientIp(req)).ok)return res.status(429).json({error:'Intenta más tarde.'});
 if(req.method==='PUT'&&(req.headers.origin!==(process.env.CLYK_PUBLIC_ORIGIN||'https://clyk-sigma.vercel.app')||
  req.headers['content-type']?.split(';')[0]?.trim()!=='application/json'||!req.body||Buffer.byteLength(JSON.stringify(req.body))>4096))return deny();
 try{
  if(!await ownerSession(req,res))return deny();
  const body=req.method==='PUT'?JSON.stringify({key:req.body.key,label:req.body.label}):undefined;
  const upstream=await surveyRequest(req.method,req.query,body);
  if(!upstream.ok)throw Error();
  const result=await upstream.json();
  console.info('survey_owner_access',req.method);
  return res.status(200).json(result);
 }catch{return res.status(503).json({error:'Servicio no disponible.'});}
}
