import {createCipheriv,createDecipheriv,createHmac,randomBytes} from 'node:crypto';

export const pendingName='__Host-clyk-pending';
const attributes='; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=';
export const expirePending=pendingName+'='+attributes+'0';

function key(){
 const secret=process.env.CLYK_SECURITY_KEY;
 if(!secret||secret.length<40)throw Error('Configuration');
 return createHmac('sha256',secret).update('clyk-pending-login-v1').digest();
}

// Pending tokens never authorize account requests. Only the matching passkey can finish login.
export function beginFactor(auth,email,issued,kind,enroll){
 const iv=randomBytes(12);
 const cipher=createCipheriv('aes-256-gcm',key(),iv);
 const {idToken,refreshToken,localId}=auth;
 const payload=JSON.stringify({idToken,refreshToken,localId,email,issued,kind,enroll});
 const body=Buffer.concat([cipher.update(payload),cipher.final()]);
 const encoded=Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64url');
 if(encoded.length>3900)throw Error('Pending session too large');
 return pendingName+'='+encoded+attributes+'180';
}

export function resumeFactor(value,issued,now=Date.now()){
 if(!value||value.length>3900||!Number.isSafeInteger(issued)||now<issued||now-issued>=180000)return null;
 try{
  const bytes=Buffer.from(value,'base64url');
  const cipher=createDecipheriv('aes-256-gcm',key(),bytes.subarray(0,12));
  cipher.setAuthTag(bytes.subarray(12,28));
  const pending=JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]));
  return pending.issued===issued?pending:null;
 }catch{return null;}
}
