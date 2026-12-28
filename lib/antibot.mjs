import {createChallenge,verifySolution} from 'altcha-lib/v1';
import {createHmac} from 'node:crypto';
const used=new Map();
function key(action,ip){
 const secret=process.env.CLYK_SECURITY_KEY;
 if(!secret||secret.length<40)throw Error('Configuration');
 return createHmac('sha256',secret).update(JSON.stringify(['bot',action,ip])).digest('hex');
}
export function challenge(action,ip){
 return createChallenge({hmacKey:key(action,ip),maxNumber:12000,expires:new Date(Date.now()+180000)});
}
export async function validProof(p,action,ip){
 if(!p||p.algorithm!=='SHA-256'||typeof p.salt!=='string'||p.salt.length>128||
    !Number.isInteger(p.number)||p.number<0||p.number>12000||typeof p.signature!=='string')return false;
 try{
  if(!await verifySolution(p,key(action,ip),true))return false;
  const now=Date.now();
  for(const [id,end] of used)if(end<=now)used.delete(id);
  if(used.has(p.signature)||used.size>=10000)return false;
  used.set(p.signature,now+185000);
  return true;
 }catch{return false;}
}
