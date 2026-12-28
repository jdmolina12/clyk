import {gzipSync,gunzipSync} from 'node:zlib';
import {createCipheriv,createDecipheriv,randomBytes,createHash} from 'node:crypto';
export function seal(data,secret){
 const key=Buffer.from(secret,'base64url');
 if(key.length!==32)throw Error('Configuration');
 const iv=randomBytes(12);
 const cipher=createCipheriv('aes-256-gcm',key,iv);
 const content=Buffer.concat([cipher.update(gzipSync(JSON.stringify(data))),cipher.final()]);
 return Buffer.concat([Buffer.from('CLYK01'),iv,cipher.getAuthTag(),content]);
}
export function openCopy(bytes,secret){
 if(bytes.subarray(0,6).toString()!=='CLYK01')throw Error('Format');
 const cipher=createDecipheriv('aes-256-gcm',Buffer.from(secret,'base64url'),bytes.subarray(6,18));
 cipher.setAuthTag(bytes.subarray(18,34));
 return JSON.parse(gunzipSync(Buffer.concat([cipher.update(bytes.subarray(34)),cipher.final()])));
}
export const checksum=bytes=>createHash('sha256').update(bytes).digest('hex');
