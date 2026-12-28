import {generateAuthenticationOptions,generateRegistrationOptions,verifyAuthenticationResponse,verifyRegistrationResponse} from '@simplewebauthn/server';
import {createHmac,randomBytes,timingSafeEqual,createHash} from 'node:crypto';
import {readFactor,writeFactor} from './google-sheets.mjs';

const reject=()=>{throw Object.assign(Error('Invalid factor'),{status:403});};
const hash=value=>createHash('sha256').update(value).digest();
function challenge(uid,kind,version,issued){
 const secret=process.env.CLYK_SECURITY_KEY;
 if(!secret||secret.length<40)reject();
 return createHmac('sha256',secret).update(JSON.stringify(['passkey',uid,kind,version,issued])).digest();
}
export function validActivationCode(kind,code){
 if(typeof code!=='string'||!['owner','developer'].includes(kind))return false;
 const expected=JSON.parse(process.env.CLYK_ENROLL_HASHES||'{}')[kind];
 return /^[0-9a-f]{64}$/.test(expected||'')&&timingSafeEqual(hash(code.trim()),Buffer.from(expected,'hex'));
}
export async function stepUp({uid,kind,email,origin,answer,activation},load=readFactor,save=writeFactor){
 if(!['owner','developer'].includes(kind)||!uid||new URL(origin).protocol!=='https:')reject();
 const rpID=new URL(origin).hostname;
 const current=await load(kind);
 if(activation&&(current||kind!=='developer'||activation.uid!==uid))reject();
 if(current&&current.uid!==uid)reject();
 const version=current?.version||'new';
 if(!answer){
  const issued=Date.now();
  const params={challenge:new Uint8Array(challenge(uid,kind,version,issued)),rpID,timeout:120000};
  const options=current?
   await generateAuthenticationOptions({...params,userVerification:'required',allowCredentials:[{id:current.id}]}):
   await generateRegistrationOptions({...params,rpName:'Clyk',userName:email,userID:new Uint8Array(hash(uid)),attestationType:'none',authenticatorSelection:{userVerification:'required'}});
  return {issued,enroll:!current,options};
 }
 const {issued,response,code}=answer;
 if(!Number.isSafeInteger(issued)||issued>Date.now()||Date.now()-issued>180000)reject();
 const verify={response,expectedOrigin:origin,expectedRPID:rpID,expectedChallenge:challenge(uid,kind,version,issued).toString('base64url'),requireUserVerification:true};
 let next;
 try{
  if(!current){
   if(!validActivationCode(kind,code))reject();
   const result=await verifyRegistrationResponse(verify);
   if(!result.verified)reject();
   const credential=result.registrationInfo.credential;
   next={uid,id:credential.id,publicKey:Buffer.from(credential.publicKey).toString('base64url'),counter:credential.counter};
  }else{
   if(response.id!==current.id)reject();
   const result=await verifyAuthenticationResponse({...verify,credential:{id:current.id,publicKey:new Uint8Array(Buffer.from(current.publicKey,'base64url')),counter:current.counter}});
   if(!result.verified)reject();
   next={...current,counter:result.authenticationInfo.newCounter};
  }
 }catch{reject();}
 next.version='factor_'+randomBytes(16).toString('hex');
 try{await save(kind,current,next,activation);}
 catch{console.error('factor_persist_failed');throw Object.assign(Error('Factor storage'),{factorStorage:true});}
 return null;
}
