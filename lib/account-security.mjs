import {createHash} from 'node:crypto';
// Instance-local protection only. Firebase also applies its own upstream limits.
const buckets=new Map();
const policies={account_read:[180,60000],challenge:[40,600000],survey:[12,600000],login:[8,900000],factor:[5,900000],activation:[5,900000],register:[5,3600000],reset_password:[4,3600000],verify_email:[4,3600000],photo:[10,600000],update:[30,600000]};
export function allowAction(action,ip,subject='',now=Date.now()){
 const policy=Object.hasOwn(policies,action)?policies[action]:null;if(!policy)return {ok:true};
 const [limit,window]=policy;
 for(const [k,v] of buckets){if(v.until<=now)buckets.delete(k);}
 const keys=[action+':ip:'+ip];
 if(subject)keys.push(action+':subject:'+createHash('sha256').update(subject).digest('hex'));
 const records=keys.map(k=>[k,buckets.get(k)||{count:0,until:now+window}]);
 const blocked=records.find(([,v])=>v.count>=limit);
 if(blocked)return {ok:false,retryAfter:Math.max(1,Math.ceil((blocked[1].until-now)/1000))};
 if(buckets.size+keys.length>10000)return {ok:false,retryAfter:60};
 for(const [k,v] of records)buckets.set(k,{count:v.count+1,until:v.until});
 return {ok:true};
}
export function clientIp(req){
 // Vercel-controlled header, not arbitrary forwarded-for lists.
 const value=req.headers['x-vercel-forwarded-for'];
 return typeof value==='string'&&value.length<=64?value.trim():req.socket?.remoteAddress||'unknown';
}
export function validJpeg(bytes){
 if(bytes.length<12||bytes.length>1048576||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)return false;
 let i=2;
 while(i+4<bytes.length){
 if(bytes[i++]!==255)return false;
 while(bytes[i]===255)i++;
 const marker=bytes[i++];
 if(marker===218||marker===217)return false;
 if(i+2>bytes.length)return false;
 const n=bytes.readUInt16BE(i);
 if(n<2||i+n>bytes.length)return false;
 if([192,193,194].includes(marker)){
 if(n<8||bytes[i+2]!==8)return false;
 const h=bytes.readUInt16BE(i+3),w=bytes.readUInt16BE(i+5);
 return w>0&&h>0&&w<=768&&h<=768;
 }
 i+=n;
 }
 return false;
}
