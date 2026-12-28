import {createSign} from 'node:crypto';
let cached, pending;
const scope='https://www.googleapis.com/auth/spreadsheets';
async function request(url, options={}){
 const response=await fetch(url,{...options,signal:AbortSignal.timeout(12000)});
 if(!response.ok) throw new Error('Google request failed: '+response.status);
 return response.json();
}
async function mint(){
 const sa=JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON||'{}');
 if(!sa.client_email||!sa.private_key)throw new Error('Missing service account configuration');
 const now=Math.floor(Date.now()/1000);
 const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
 const unsigned=encode({alg:'RS256',typ:'JWT'})+'.'+encode({iss:sa.client_email,scope,aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600});
 const assertion=unsigned+'.'+createSign('RSA-SHA256').update(unsigned).sign(sa.private_key,'base64url');
 const result=await request('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})});
 if(!result.access_token)throw new Error('Missing access token');
 cached={token:result.access_token,expires:Date.now()+Number(result.expires_in||3600)*1000};
 return cached.token;
}
export async function sheetsToken(){
 if(cached&&cached.expires>Date.now()+60000)return cached.token;
 if(!pending)pending=mint().finally(()=>{pending=undefined;});
 return pending;
}
export const USER_HEADERS=Object.freeze(['user_id','firebase_uid','first_name','last_name','email','phone','province','role','status','profile_image_id','email_verified','created_at','updated_at','last_login']);
export const TABLES=Object.freeze(['Users','Businesses','BusinessMembers','Categories','Vehicles','Services','Availability','Bookings','Favorites','Offers','Reviews','Images','Folders','Notifications','AuditLogs','Settings','FinancialLedger','PaymentSandbox']);
async function call(path,options={}){
 const id=process.env.GOOGLE_SHEETS_SPREADSHEET_ID;
 if(!id||!/^[\w-]+$/.test(id))throw new Error('Invalid spreadsheet configuration');
 const token=await sheetsToken();
 return request('https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(id)+path,{...options,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'}});
}
function rangePath(table,range){
 if(!TABLES.includes(table)||!/^[A-Z]+[1-9]\d*(?::[A-Z]+[1-9]\d*)?$/.test(range))throw new Error('Invalid range');
 return '/values/'+encodeURIComponent(table+'!'+range);
}
export async function readRows(table,range,{unformatted=false}={}){
 const query=unformatted?'?valueRenderOption=UNFORMATTED_VALUE':'';
 return (await call(rangePath(table,range)+query)).values||[];
}
export async function appendRows(table,range,values){
 return call(rangePath(table,range)+':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS',{method:'POST',body:JSON.stringify({values})});
}
export async function checkSchema(){
 const meta=await call('?fields=sheets(properties(title))');
 const names=new Set((meta.sheets||[]).map(s=>s.properties.title));
 const rows=await readRows('Users','A1:N1');
 return TABLES.filter(t=>!['FinancialLedger','PaymentSandbox'].includes(t)).every(t=>names.has(t))&&USER_HEADERS.every((h,i)=>rows[0]?.[i]===h);
}

export async function registerFolders(folders){
 const rows=await readRows('Folders','A1:F1000');
 const headers=['folder_key','folder_name','drive_folder_id','parent_folder_id','status','created_at'];
 if(headers.some((h,i)=>rows[0]?.[i]!==h))throw new Error('Invalid Folders schema');
 const missing=[];
 for(const f of folders){
  const key=f.name.toLowerCase();
  const matches=rows.slice(1).filter(r=>String(r[0]).toLowerCase()===key);
  if(matches.length>1||(matches.length===1&&(matches[0][2]!==f.id||matches[0][3]!==f.parent)))throw new Error('Conflicting folder mapping');
  if(!matches.length)missing.push([key,f.name,f.id,f.parent,'active',new Date().toISOString()]);
 }
 if(missing.length)await appendRows('Folders','A1:F1000',missing);
 return folders.length;
}

export async function updateRows(table,range,values){return call(rangePath(table,range)+'?valueInputOption=RAW',{method:'PUT',body:JSON.stringify({values})});}

export const FINANCE_HEADERS=['entry_id','booking_id','business_id','gross_cents','currency','payment_reference','received_at','received_by','payout_status','bank_revision','payout_reference','paid_at','paid_by','commission_bps','commission_cents','net_cents','source'];
export async function financeTableReady(){
 const meta=await call('?fields=sheets(properties(title))');return (meta.sheets||[]).some(s=>s.properties.title==='FinancialLedger');
}
export async function initializeFinanceTable(){
 if(!await financeTableReady()){
 try{await call(':batchUpdate',{method:'POST',body:JSON.stringify({requests:[{addSheet:{properties:{title:'FinancialLedger',gridProperties:{rowCount:1000,columnCount:17,frozenRowCount:1}}}}]})});}catch(e){if(!await financeTableReady())throw e;}
 }
 const meta=await call('?fields=sheets(properties(sheetId,title,gridProperties(columnCount)))');
 const sheet=meta.sheets?.find(s=>s.properties.title==='FinancialLedger')?.properties;
 if(!sheet)throw Error('Missing ledger');
 const old=await readRows('FinancialLedger','A1:M1');
 if(old.length&&FINANCE_HEADERS.slice(0,13).some((h,i)=>old[0]?.[i]!==h))throw Error('Finance schema mismatch');
 if(sheet.gridProperties.columnCount<17)await call(':batchUpdate',{method:'POST',body:JSON.stringify({requests:[{appendDimension:{sheetId:sheet.sheetId,dimension:'COLUMNS',length:17-sheet.gridProperties.columnCount}}]})});
 const extra=(await readRows('FinancialLedger','N1:Q1'))[0]||[];
 if(extra.some((v,i)=>v&&v!==FINANCE_HEADERS[i+13]))throw Error('Finance extension mismatch');
 if(!old.length)await updateRows('FinancialLedger','A1:Q1',[FINANCE_HEADERS]);
 else await updateRows('FinancialLedger','N1:Q1',[FINANCE_HEADERS.slice(13)]);
}

/* Fixed named range ID is an exclusive lock: Google rejects a duplicate ID.
 * Never expire/reclaim automatically; uncertain outcomes require reconciliation.
 */
const WRITE_LOCK_ID='clyk_critical_write_lock_v1';
export async function acquireCriticalWrite(){
 const meta=await call('?fields=sheets(properties(sheetId,title))');
 const sheet=meta.sheets?.find(s=>s.properties.title==='Settings');
 if(!Number.isInteger(sheet?.properties?.sheetId))throw Error('Missing lock anchor');
 try{await call(':batchUpdate',{method:'POST',body:JSON.stringify({requests:[{addNamedRange:{namedRange:{namedRangeId:WRITE_LOCK_ID,name:WRITE_LOCK_ID,range:{sheetId:sheet.properties.sheetId,startRowIndex:0,endRowIndex:1,startColumnIndex:0,endColumnIndex:1}}}}]})});}
 catch{throw Object.assign(Error('Hay una operación en curso o el registro requiere revisión. Intenta nuevamente.'),{businessStatus:409});}
}
export async function releaseCriticalWrite(){await call(':batchUpdate',{method:'POST',body:JSON.stringify({requests:[{deleteNamedRange:{namedRangeId:WRITE_LOCK_ID}}]})});}

export const SANDBOX_HEADERS=['booking_id','user_id','amount_cents','currency','order_id','transaction_id','status','provider','updated_at'];
export async function sandboxReady(){const m=await call('?fields=sheets(properties(title))');return (m.sheets||[]).some(s=>s.properties.title==='PaymentSandbox');}
export async function initializeSandbox(){
 if(!await sandboxReady()){try{await call(':batchUpdate',{method:'POST',body:JSON.stringify({requests:[{addSheet:{properties:{title:'PaymentSandbox',gridProperties:{rowCount:1000,columnCount:9,frozenRowCount:1}}}}]})});}catch(e){if(!await sandboxReady())throw e;}}
 const rows=await readRows('PaymentSandbox','A1:I1');
 if(!rows.length)await updateRows('PaymentSandbox','A1:I1',[SANDBOX_HEADERS]);
 else if(SANDBOX_HEADERS.some((h,i)=>rows[0]?.[i]!==h))throw Error('Sandbox schema mismatch');
}

export async function financeSchemaReady(){
 const meta=await call('?fields=sheets(properties(title,gridProperties(columnCount)))');
 const sheet=meta.sheets?.find(s=>s.properties.title==='FinancialLedger')?.properties;
 if(!sheet||sheet.gridProperties.columnCount<17)return false;
 const rows=await readRows('FinancialLedger','A1:Q1');
 return FINANCE_HEADERS.every((h,i)=>rows[0]?.[i]===h);
}
// Both rows are updated together using an atomic Sheets spreadsheets.batchUpdate request.
export async function recordFinanceReceipt(ledgerRow,bookingRow,values,now){
 if(!Number.isInteger(ledgerRow)||ledgerRow<2||ledgerRow>1000||!Number.isInteger(bookingRow)||bookingRow<2||bookingRow>1000||values.length!==17)throw Error('Invalid receipt row');
 const meta=await call('?fields=sheets(properties(sheetId,title))');
 const id=name=>{const p=meta.sheets?.find(s=>s.properties.title===name)?.properties;if(!p||!Number.isInteger(p.sheetId))throw Error('Missing finance sheet');return p.sheetId;};
 const write=(sheetId,row,column,items)=>({updateCells:{start:{sheetId,rowIndex:row-1,columnIndex:column},rows:[{values:items.map(v=>({userEnteredValue:{stringValue:String(v)}}))}],fields:'userEnteredValue'}});
 return call(':batchUpdate',{method:'POST',body:JSON.stringify({requests:[write(id('FinancialLedger'),ledgerRow,0,values),write(id('Bookings'),bookingRow,10,['paid']),write(id('Bookings'),bookingRow,13,[now])]})});
}

// An atomic named-range rotation prevents concurrent reuse, including synced passkeys with zero counters.
function factorTitle(kind){
 if(!['owner','developer'].includes(kind))throw Error('Invalid role');
 return 'ClykKey_'+kind;
}
export async function readFactor(kind){
 const title=factorTitle(kind);
 const meta=await call('?fields=sheets(properties(title))');
 if(!meta.sheets.some(s=>s.properties.title===title))return null;
 const record=await call('/values/'+encodeURIComponent(title+'!A1'));
 const data=JSON.parse(record.values[0][0]);
 if(!data.uid||!data.version||!data.id||!data.publicKey)throw Error('Incomplete factor');
 return data;
}
export async function writeFactor(kind,current,next,activation){
 const title=factorTitle(kind);
 const sheetId=kind==='owner'?1817320901:1817320902;
 const requests=current?[{deleteNamedRange:{namedRangeId:current.version}}]:[{addSheet:{properties:{title,sheetId,hidden:true,gridProperties:{rowCount:1,columnCount:1}}}}];
 if(activation){
  if(current||kind!=='developer'||!Number.isInteger(activation.index)||activation.index<1)throw Error('Activation');
  const rows=await readRows('Users','A1:N1000');
  const row=rows[activation.index];
  if(row?.[1]!==next.uid||row[7]!=='user'||row[8]!=='active'||row[4]?.toLowerCase()!==JSON.parse(process.env.CLYK_ADMIN_IDENTITIES).developer)throw Error('Activation');
  const meta=await call('?fields=sheets(properties(sheetId,title))');
  const id=meta.sheets.find(s=>s.properties.title==='Users').properties.sheetId;
  requests.push({updateCells:{start:{sheetId:id,rowIndex:activation.index,columnIndex:7},rows:[{values:[{userEnteredValue:{stringValue:'admin'}}]}],fields:'userEnteredValue'}});
 }
 requests.push({addNamedRange:{namedRange:{name:next.version,namedRangeId:next.version,range:{sheetId,startRowIndex:0,endRowIndex:1,startColumnIndex:0,endColumnIndex:1}}}},
 {updateCells:{start:{sheetId,rowIndex:0,columnIndex:0},rows:[{values:[{userEnteredValue:{stringValue:JSON.stringify(next)}}]}],fields:'userEnteredValue'}});
 await call(':batchUpdate',{method:'POST',body:JSON.stringify({requests})});
}
export async function snapshot(){
 const data=await call('?includeGridData=true&fields=spreadsheetId,namedRanges,sheets(properties,data(rowData(values(userEnteredValue))))');
 if(!data.sheets?.some(s=>s.properties.title==='Users'&&s.data?.[0]?.rowData?.length>1))throw Error('Empty snapshot');
 return data;
}
