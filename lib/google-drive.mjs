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
