let cached, pending;
const base='https://www.googleapis.com/drive/v3';
async function renew(){
 const {GOOGLE_DRIVE_CLIENT_ID:client_id,GOOGLE_DRIVE_CLIENT_SECRET:client_secret,GOOGLE_DRIVE_REFRESH_TOKEN:refresh_token}=process.env;
 if(!client_id||!client_secret||!refresh_token)throw Object.assign(new Error('Drive configuration missing'),{code:'OAUTH_CONFIGURATION'});
 const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({client_id,client_secret,refresh_token,grant_type:'refresh_token'}),signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Object.assign(new Error('Drive authorization failed'),{code:'OAUTH_REJECTED'});
 const d=await r.json();
 if(!d.access_token)throw Object.assign(new Error('Drive token missing'),{code:'OAUTH_REJECTED'});
 cached={token:d.access_token,expires:Date.now()+Number(d.expires_in||3600)*1000};
 return cached.token;
}
async function token(){
 if(cached&&cached.expires>Date.now()+60000)return cached.token;
 if(!pending)pending=renew().finally(()=>{pending=undefined;});
 return pending;
}
async function request(path,options={}){
 const t=await token();
 const r=await fetch(base+path,{...options,headers:{...options.headers,Authorization:'Bearer '+t},signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Object.assign(new Error('Drive request failed'),{status:r.status,code:r.status===404?'FOLDER_NOT_VISIBLE':r.status===403?'DRIVE_PERMISSION':r.status===401?'OAUTH_REJECTED':'DRIVE_REQUEST_FAILED'});
 return r.json();
}
const mime='application/vnd.google-apps.folder';
export const FOLDERS=Object.freeze(['Businesses','Vehicles','Profiles','Services','Offers','Documents']);
export async function inspectRoot(){
 const id=process.env.GOOGLE_DRIVE_FOLDER_ID;
 if(!id||!/^[\w-]+$/.test(id))throw Object.assign(new Error('Drive folder configuration invalid'),{code:'FOLDER_CONFIGURATION'});
 const root=await request('/files/'+encodeURIComponent(id)+'?fields=id,mimeType,trashed,capabilities(canAddChildren)');
 if(root.mimeType!==mime||root.trashed||!root.capabilities?.canAddChildren)throw Object.assign(new Error('Drive root unavailable'),{code:'FOLDER_NOT_WRITABLE'});
 return root;
}
async function listFolders(root){
 const q="'"+root.id+"' in parents and trashed = false and mimeType = '"+mime+"'";
 const found=new Map();
 let pageToken;
 do{
 const params=new URLSearchParams({q,fields:'nextPageToken,files(id,name,capabilities(canAddChildren))',pageSize:'100'});
 if(pageToken)params.set('pageToken',pageToken);
 const result=await request('/files?'+params.toString());
 for(const file of result.files||[]){
 if(!FOLDERS.includes(file.name))continue;
 const matches=found.get(file.name)||[];
 matches.push(file);
 found.set(file.name,matches);
 }
 pageToken=result.nextPageToken;
 }while(pageToken);
 return found;
}

export async function inspectFolders(){
 const root=await inspectRoot(), found=await listFolders(root);
 return FOLDERS.map(name=>{const matches=found.get(name)||[];return {name,ready:matches.length===1&&matches[0].capabilities?.canAddChildren===true};});
}
export async function initializeFolders(){
 const root=await inspectRoot(), found=await listFolders(root);
 for(const name of FOLDERS){
  const matches=found.get(name)||[];
  if(matches.length>1||(matches.length===1&&!matches[0].capabilities?.canAddChildren))throw new Error('Ambiguous or unwritable folder');
 }
 const folders=[];
 for(const name of FOLDERS){
  let file=found.get(name)?.[0];
  if(!file){
   file=await request('/files?fields=id,name,capabilities(canAddChildren)',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,mimeType:mime,parents:[root.id]})});
  }
  if(!file.id||!file.capabilities?.canAddChildren)throw new Error('Folder not writable');
  folders.push({name,id:file.id,parent:root.id});
 }
 return folders;
}

export async function uploadProfilePhoto(uid,bytes){
 const root=await inspectRoot(), folders=await listFolders(root), matches=folders.get('Profiles')||[];
 if(matches.length!==1||!matches[0].capabilities?.canAddChildren)throw new Error('Profile folder unavailable');
 const boundary='clyk-'+(await import('node:crypto')).randomUUID();
 const metadata={name:'profile-'+uid+'.jpg',parents:[matches[0].id],mimeType:'image/jpeg',appProperties:{clykOwner:uid,clykType:'profile'}};
 const body=Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(metadata)+'\r\n--'+boundary+'\r\nContent-Type: image/jpeg\r\n\r\n'),bytes,Buffer.from('\r\n--'+boundary+'--\r\n')]);
 const t=await token();
 const r=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'multipart/related; boundary='+boundary},body,signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw new Error('Image upload failed');
 const d=await r.json();if(!d.id)throw new Error('Missing file ID');return d.id;
}
export async function readProfilePhoto(uid,id){
 if(!/^[\w-]+$/.test(id))throw new Error('Invalid image');
 const metadata=await request('/files/'+encodeURIComponent(id)+'?fields=mimeType,trashed,appProperties,size');
 if(metadata.trashed||metadata.mimeType!=='image/jpeg'||metadata.appProperties?.clykOwner!==uid||metadata.appProperties?.clykType!=='profile'||Number(metadata.size)>1048576)throw new Error('Invalid image');
 const t=await token();
 const r=await fetch(base+'/files/'+encodeURIComponent(id)+'?alt=media',{headers:{Authorization:'Bearer '+t},signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw new Error('Image unavailable');
 const bytes=Buffer.from(await r.arrayBuffer());if(bytes.length>1048576)throw new Error('Image too large');return bytes;
}

export async function uploadBusinessImage(businessId,kind,bytes){
 if(!/^[\w-]+$/.test(businessId)||!['logo','cover'].includes(kind))throw new Error('Invalid business image');
 const root=await inspectRoot(),folders=await listFolders(root),matches=folders.get('Businesses')||[];
 if(matches.length!==1||!matches[0].capabilities?.canAddChildren)throw new Error('Business folder unavailable');
 const boundary='clyk-'+(await import('node:crypto')).randomUUID();
 const metadata={name:businessId+'-'+kind+'.jpg',parents:[matches[0].id],mimeType:'image/jpeg',appProperties:{clykBusiness:businessId,clykType:kind}};
 const body=Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(metadata)+'\r\n--'+boundary+'\r\nContent-Type: image/jpeg\r\n\r\n'),bytes,Buffer.from('\r\n--'+boundary+'--\r\n')]);
 const t=await token();
 const r=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'multipart/related; boundary='+boundary},body,signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw new Error('Image upload failed');
 const d=await r.json();if(!d.id)throw new Error('Missing file ID');return d.id;
}
export async function readBusinessImage(businessId,kind,id){
 if(!/^[\w-]+$/.test(id)||!['logo','cover'].includes(kind))throw new Error('Invalid business image');
 const m=await request('/files/'+encodeURIComponent(id)+'?fields=mimeType,trashed,appProperties,size');
 if(m.trashed||m.mimeType!=='image/jpeg'||m.appProperties?.clykBusiness!==businessId||m.appProperties?.clykType!==kind||Number(m.size)>1048576)throw new Error('Invalid business image');
 const t=await token(),r=await fetch(base+'/files/'+encodeURIComponent(id)+'?alt=media',{headers:{Authorization:'Bearer '+t},signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw new Error('Image unavailable');
 const bytes=Buffer.from(await r.arrayBuffer());if(bytes.length>1048576)throw new Error('Image too large');return bytes;
}

async function identityFolder(){
 const root=await inspectRoot(),folders=await listFolders(root),matches=folders.get('Documents')||[];
 if(matches.length!==1||!matches[0].capabilities?.canAddChildren)throw Error('Documents folder unavailable');
 return matches[0].id;
}
async function identityFiles(businessId){
 if(!/^[a-f0-9-]{36}$/i.test(businessId))throw Error('Invalid business identifier');
 const folder=await identityFolder();
 const q="'"+folder+"' in parents and trashed = false and appProperties has { key='clykBusiness' and value='"+businessId+"' } and appProperties has { key='clykType' and value='identity-v1' }";
 const d=await request('/files?'+new URLSearchParams({q,fields:'nextPageToken,files(id,mimeType,size)',pageSize:'100'}).toString());
 if(d.nextPageToken||d.files?.length>1)throw Error('Ambiguous identity documents');
 return {folder,file:d.files?.[0]};
}
export async function uploadIdentityEnvelope(businessId,bytes){
 const {folder,file}=await identityFiles(businessId);
 if(file||bytes.length>1100000)throw Error('Invalid identity upload');
 const boundary='clyk-'+(await import('node:crypto')).randomUUID();
 const metadata={name:'application-'+businessId+'.enc',parents:[folder],mimeType:'application/octet-stream',appProperties:{clykBusiness:businessId,clykType:'identity-v1'}};
 const body=Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(metadata)+'\r\n--'+boundary+'\r\nContent-Type: application/octet-stream\r\n\r\n'),bytes,Buffer.from('\r\n--'+boundary+'--\r\n')]);
 const t=await token(),r=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'multipart/related; boundary='+boundary},body,signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('Identity upload failed');
 const d=await r.json();if(!d.id)throw Error('Missing file ID');return d.id;
}
export async function readIdentityEnvelope(businessId){
 const {file}=await identityFiles(businessId);
 if(!file)return null;
 if(file.mimeType!=='application/octet-stream'||Number(file.size)>1100000)throw Error('Invalid identity file');
 const t=await token(),r=await fetch(base+'/files/'+encodeURIComponent(file.id)+'?alt=media',{headers:{Authorization:'Bearer '+t},signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('Identity unavailable');
 const bytes=Buffer.from(await r.arrayBuffer());if(bytes.length>1100000)throw Error('Identity too large');return bytes;
}

async function bankFiles(businessId){
 if(!/^[a-f0-9-]{36}$/i.test(businessId))throw Error('Invalid business identifier');
 const folder=await identityFolder();
 const q="'"+folder+"' in parents and trashed = false and appProperties has { key='clykBusiness' and value='"+businessId+"' } and appProperties has { key='clykType' and value='bank-v1' }";
 const d=await request('/files?'+new URLSearchParams({q,fields:'nextPageToken,files(id,mimeType,size)',pageSize:'100'}));
 if(d.nextPageToken||d.files?.length>1)throw Error('Ambiguous bank records');
 return {folder,file:d.files?.[0]};
}
export async function readBankEnvelope(businessId){
 const {file}=await bankFiles(businessId);if(!file)return null;
 if(file.mimeType!=='application/octet-stream'||Number(file.size)>16384)throw Error('Invalid bank record');
 const t=await token(),r=await fetch(base+'/files/'+encodeURIComponent(file.id)+'?alt=media',{headers:{Authorization:'Bearer '+t},signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('Bank record unavailable');
 const bytes=Buffer.from(await r.arrayBuffer());if(bytes.length>16384)throw Error('Bank record too large');return bytes;
}
export async function saveBankEnvelope(businessId,bytes){
 if(bytes.length>16384)throw Error('Bank record too large');
 const {folder,file}=await bankFiles(businessId),t=await token();
 if(file){
 const r=await fetch('https://www.googleapis.com/upload/drive/v3/files/'+encodeURIComponent(file.id)+'?uploadType=media',{method:'PATCH',headers:{Authorization:'Bearer '+t,'Content-Type':'application/octet-stream'},body:bytes,signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('Bank record update failed');return;
 }
 const boundary='clyk-'+(await import('node:crypto')).randomUUID();
 const metadata={name:'bank-'+businessId+'.enc',parents:[folder],mimeType:'application/octet-stream',appProperties:{clykBusiness:businessId,clykType:'bank-v1'}};
 const body=Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(metadata)+'\r\n--'+boundary+'\r\nContent-Type: application/octet-stream\r\n\r\n'),bytes,Buffer.from('\r\n--'+boundary+'--\r\n')]);
 const r=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'multipart/related; boundary='+boundary},body,signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('Bank record creation failed');
}

export async function uploadVehiclePhoto(owner,vehicleId,bytes){
 if(!/^[\w-]+$/.test(vehicleId)||bytes.length>1048576)throw Error('Invalid vehicle photo');
 const root=await inspectRoot(),folders=await listFolders(root),matches=folders.get('Vehicles')||[];
 if(matches.length!==1||!matches[0].capabilities?.canAddChildren)throw Error('Vehicle folder unavailable');
 const boundary='clyk-'+(await import('node:crypto')).randomUUID();
 const metadata={name:vehicleId+'.jpg',parents:[matches[0].id],mimeType:'image/jpeg',appProperties:{clykOwner:owner,clykVehicle:vehicleId,clykType:'vehicle-photo'}};
 const body=Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(metadata)+'\r\n--'+boundary+'\r\nContent-Type: image/jpeg\r\n\r\n'),bytes,Buffer.from('\r\n--'+boundary+'--\r\n')]);
 const t=await token(),r=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',{method:'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'multipart/related; boundary='+boundary},body,signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('Vehicle photo upload failed');const d=await r.json();if(!d.id)throw Error('Missing file ID');return d.id;
}
export async function readVehiclePhoto(owner,vehicleId,id){
 if(!/^[\w-]+$/.test(id))throw Error('Invalid image');
 const m=await request('/files/'+encodeURIComponent(id)+'?fields=mimeType,trashed,appProperties,size');
 if(m.trashed||m.mimeType!=='image/jpeg'||m.appProperties?.clykOwner!==owner||m.appProperties?.clykVehicle!==vehicleId||m.appProperties?.clykType!=='vehicle-photo'||!Number.isFinite(Number(m.size))||Number(m.size)>1048576)throw Error('Invalid image');
 const t=await token(),r=await fetch(base+'/files/'+encodeURIComponent(id)+'?alt=media',{headers:{Authorization:'Bearer '+t},signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('Image unavailable');const bytes=Buffer.from(await r.arrayBuffer());if(bytes.length>1048576)throw Error('Image too large');return bytes;
}

export async function storeCopy(bytes,sha256){
 const boundary='ClykBackup'+crypto.randomUUID();
 const name='Clyk-'+new Date().toISOString().replaceAll(':','-')+'.clyk';
 // No shared parent. Drive creates the encrypted file in the OAuth owner's private root.
 const metadata={name,mimeType:'application/octet-stream',appProperties:{clykType:'backup-v1'}};
 const body=Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(metadata)+'\r\n--'+boundary+'\r\nContent-Type: application/octet-stream\r\n\r\n'),bytes,Buffer.from('\r\n--'+boundary+'--\r\n')]);
 const url='https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,sha256Checksum,shared';
 const r=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+await token(),'Content-Type':'multipart/related; boundary='+boundary},body,signal:AbortSignal.timeout(30000),redirect:'error'});
 if(!r.ok)throw Error('Upload');
 const result=await r.json();
 if(!result.id||result.shared||result.sha256Checksum!==sha256)throw Error('Verification');
}
