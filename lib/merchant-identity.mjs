import {createCipheriv,createDecipheriv,randomBytes,hkdfSync} from 'node:crypto';
import {validJpeg} from './account-security.mjs';
const fail=(message)=>Object.assign(new Error(message),{businessStatus:400});
const clean=(v,max)=>typeof v==='string'&&v.trim().length<=max?v.trim():'';
function key(version){
 const configured=process.env.CLYK_DOCUMENT_KEY;
 if(version===2){if(!/^[a-fA-F0-9]{64}$/.test(configured||''))throw Error('Invalid document encryption configuration');return Buffer.from(configured,'hex');}
 const privateKey=JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON||'{}').private_key;
 if(!privateKey)throw Error('Missing document encryption configuration');
 return Buffer.from(hkdfSync('sha256',privateKey,'clyk-document-v1','merchant-identity-envelope',32));
}
function image(v){if(typeof v!=='string'||v.length>480000||!/^[A-Za-z0-9+/]+={0,2}$/.test(v))throw fail('Adjunta fotografías válidas de la cédula.');const bytes=Buffer.from(v,'base64');if(!validJpeg(bytes))throw fail('Adjunta fotografías JPEG válidas y legibles.');return v;}
export function validateApplication(b){
 const representative=clean(b.representative,160),cedula=clean(b.cedula,40),ruc=clean(b.ruc,60);
 if(!representative||!cedula||!ruc||!/^[A-Za-z0-9 -]{3,40}$/.test(cedula)||!/^[A-Za-z0-9 .-]{3,60}$/.test(ruc)||b.identity_consent!==true)throw fail('Completa la identificación del representante y autoriza su revisión.');
 const lat=b.latitude===''||b.latitude==null?NaN:Number(b.latitude),lng=b.longitude===''||b.longitude==null?NaN:Number(b.longitude);
 if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat<7||lat>10||lng< -84||lng> -77)throw fail('Indica las coordenadas del comercio en Panamá.');
 return {representative,cedula,ruc,front:image(b.cedula_front),back:image(b.cedula_back),latitude:lat,longitude:lng};
}
export function encryptApplication(id,record){
 const version=process.env.CLYK_DOCUMENT_KEY?2:1,iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(version),iv);
 cipher.setAAD(Buffer.from('clyk-identity-v1:'+id));
 const payload=Buffer.concat([cipher.update(JSON.stringify(record),'utf8'),cipher.final()]);
 return Buffer.concat([Buffer.from([version]),iv,cipher.getAuthTag(),payload]);
}
export function decryptApplication(id,bytes){
 if(bytes.length<30||bytes.length>1100000||![1,2].includes(bytes[0]))throw Error('Invalid document envelope');
 const decipher=createDecipheriv('aes-256-gcm',key(bytes[0]),bytes.subarray(1,13));
 decipher.setAAD(Buffer.from('clyk-identity-v1:'+id));decipher.setAuthTag(bytes.subarray(13,29));
 return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(29)),decipher.final()]).toString('utf8'));
}
