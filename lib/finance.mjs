import {randomUUID} from 'node:crypto';
import {readRows,appendRows,updateRows,financeSchemaReady,initializeFinanceTable,FINANCE_HEADERS,recordFinanceReceipt} from './google-sheets.mjs';
import {requirePrincipal,requireAdministrator,merchantFromRows,tableRows,BUSINESS_HEADERS,MEMBER_HEADERS,businessApproved} from './permissions.mjs';
import {bankRecord} from './bank.mjs';
import {notify} from './notifications.mjs';
const fail=(status,message)=>Object.assign(Error(message),{businessStatus:status});
const KH=['booking_id','user_id','business_id','service_id','vehicle_id','booking_date','booking_time','price','currency','status','payment_status','notes','created_at','updated_at','cancelled_at'];
const reference=v=>typeof v==='string'&&/^[A-Za-z0-9_.\/ -]{3,100}$/.test(v.trim())?v.trim():'';
export function cents(v){const s=String(v);if(!/^\d{1,7}(\.\d{1,2})?$/.test(s))throw fail(400,'Importe inválido.');const [a,b='']=s.split('.');return Number(a)*100+Number(b.padEnd(2,'0'));}
const locks=new Map();
async function locked(k,fn){const old=locks.get(k)||Promise.resolve();let release;const next=new Promise(r=>release=r);locks.set(k,next);await old;try{return await fn();}finally{release();if(locks.get(k)===next)locks.delete(k);}}
export function configuredCommission(){const raw=process.env.CLYK_COMMISSION_BPS;if(typeof raw!=='string'||!/^\d{1,4}$/.test(raw)||Number(raw)>=10000)return null;return Number(raw);}
export function splitAmount(gross,bps){if(!Number.isSafeInteger(gross)||gross<=0||!Number.isInteger(bps)||bps<0||bps>=10000)throw fail(400,'Comisión o importe inválido.');const fee=Math.floor((gross*bps+5000)/10000);return {commission_bps:bps,commission_cents:fee,net_cents:gross-fee};}
function rowSplit(r){
 const gross=Number(r[3]);if(!Number.isSafeInteger(gross)||gross<=0)throw Error('Invalid ledger amount');
 // Legacy entries were recorded before commission rules; preserve the original gross payout.
 if(r.slice(13,17).every(v=>v==null||v===''))return {...splitAmount(gross,0),source:'legacy_manual'};
 const bps=Number(r[13]),split=splitAmount(gross,bps);
 if(r[13]===''||r[14]===''||r[15]===''||r[13]==null||r[14]==null||r[15]==null||Number(r[14])!==split.commission_cents||Number(r[15])!==split.net_cents||!['external_manual'].includes(r[16]))throw Error('Invalid ledger split');
 return {...split,source:r[16]};
}
const dto=(r,admin)=>({id:r[0],booking_id:r[1],business_id:r[2],gross_cents:Number(r[3]),...rowSplit(r),currency:r[4],received_at:r[6],payout_status:r[8],paid_at:r[11]||'',...(admin?{payment_reference:r[5],bank_revision:r[9],payout_reference:r[10]}:{})});
export function totals(rows){return rows.reduce((a,r)=>{const c=Number(r[3]),split=rowSplit(r);if(r[4]!=='USD'||!['pending','paid'].includes(r[8]))throw Error('Invalid ledger record');a.received_cents+=c;a.commission_cents+=split.commission_cents;a.net_cents+=split.net_cents;if(r[8]==='paid')a.paid_cents+=split.net_cents;else a.pending_cents+=split.net_cents;return a;},{received_cents:0,commission_cents:0,net_cents:0,paid_cents:0,pending_cents:0});}
function checkLedger(rows){const ids=new Set(),bookings=new Set(),receipts=new Set(),payouts=new Set();for(const r of rows){if(!r[0]||!r[1]||!r[2]||!r[5]||ids.has(r[0])||bookings.has(r[1])||receipts.has(r[5])||(r[8]==='paid'&&(!r[10]||payouts.has(r[10]))))throw fail(409,'El registro financiero necesita conciliación administrativa.');ids.add(r[0]);bookings.add(r[1]);receipts.add(r[5]);if(r[10])payouts.add(r[10]);}totals(rows);}
export async function financeFor(identity,b){
 const p=await requirePrincipal(identity,{verified:true}),admin=b.action.startsWith('finance_admin_');
 if(admin)requireAdministrator(p);
 if(b.action==='finance_admin_setup'){await initializeFinanceTable();return {ok:true};}
 const br=tableRows(await readRows('Businesses','A1:S1000'),BUSINESS_HEADERS);
 if(!admin){const m=tableRows(await readRows('BusinessMembers','A1:G1000'),MEMBER_HEADERS);merchantFromRows(p,b.business_id,br,m);}
 if(!await financeSchemaReady()){if(['finance_admin_list','finance_list'].includes(b.action))return {ready:false};throw fail(409,'Inicializa o actualiza el registro financiero antes de continuar.');}
 const readLedger=async()=>{const rows=tableRows(await readRows('FinancialLedger','A1:Q1000'),FINANCE_HEADERS);checkLedger(rows);return rows;};
 if(b.action==='finance_admin_list'||b.action==='finance_list'){
 const all=await readLedger(),rows=admin?all:all.filter(r=>r[2]===b.business_id);
 const ks=tableRows(await readRows('Bookings','A1:O1000'),KH);
 return {ready:true,commission_bps:admin?configuredCommission():null,totals:totals(rows),entries:rows.map(r=>dto(r,admin)),businesses:admin?br.map(r=>({id:r[0],name:r[2],status:r[15]})):[],eligible:admin?ks.filter(r=>r[9]==='completed'&&r[8]==='USD'&&r[10]==='unpaid'&&!all.some(x=>x[1]===r[0])).map(r=>({id:r[0],business_id:r[2],date:r[5],gross_cents:cents(r[7])})):[],discrepancies:admin?ks.filter(r=>r[10]==='paid'?!all.some(x=>x[1]===r[0]):all.some(x=>x[1]===r[0])).map(r=>({booking_id:r[0],payment_status:r[10],has_ledger:all.some(x=>x[1]===r[0])})):[]};
 }
 if(!['finance_admin_receive','finance_admin_payout','finance_admin_reconcile'].includes(b.action))throw fail(400,'Solicitud inválida.');
 return locked('ledger',async()=>{
 const rows=await readLedger(),ks=tableRows(await readRows('Bookings','A1:O1000'),KH);
 if(b.action==='finance_admin_reconcile'){
 const matches=ks.map((r,i)=>({r,i:i+2})).filter(x=>x.r[0]===b.booking_id),entries=rows.filter(r=>r[1]===b.booking_id);
 if(matches.length!==1||entries.length!==1||matches[0].r[10]!=='unpaid'||matches[0].r[9]!=='completed'||matches[0].r[2]!==entries[0][2]||matches[0].r[8]!==entries[0][4]||cents(matches[0].r[7])!==Number(entries[0][3])||b.confirmed!==true)throw fail(409,'La discrepancia requiere revisión manual.');
 await updateRows('Bookings','K'+matches[0].i,[['paid']]);return {ok:true};
 }
 if(b.action==='finance_admin_receive'){
 const match=ks.map((r,i)=>({r,i:i+2})).filter(x=>x.r[0]===b.booking_id);
 if(match.length!==1||match[0].r[9]!=='completed'||match[0].r[8]!=='USD'||match[0].r[10]!=='unpaid')throw fail(409,'La reserva debe estar completada en USD.');
 const {r,i:bookingRow}=match[0],ref=reference(b.reference),gross=cents(r[7]);
 const bps=configuredCommission();if(bps===null)throw fail(409,'Define la comisión de Clyk antes de registrar cobros.');
 if(b.commission_bps!==bps)throw fail(409,'La comisión cambió. Actualiza el panel y revisa el importe.');
 const split=splitAmount(gross,bps);if(split.net_cents<=0)throw fail(400,'El importe neto debe ser positivo.');
 if(!ref||b.confirmed!==true||gross<=0||cents(b.amount)!==gross)throw fail(400,'Confirma el cobro externo por el importe exacto de la reserva.');
 if(rows.length>=999||rows.some(x=>x[1]===r[0]||x[5]===ref))throw fail(409,'Cobro duplicado o límite alcanzado.');
 const now=new Date().toISOString();await recordFinanceReceipt(rows.length+2,bookingRow,[randomUUID(),r[0],r[2],String(gross),'USD',ref,now,p.id,'pending','','','','',String(bps),String(split.commission_cents),String(split.net_cents),'external_manual'],now);return {ok:true};
 }
 const matches=rows.map((r,i)=>({r,i:i+2})).filter(x=>x.r[0]===b.id);if(matches.length!==1)throw fail(404,'Liquidación no encontrada.');
 const {r,i}=matches[0],ref=reference(b.reference);
 const booking=ks.filter(x=>x[0]===r[1]);if(booking.length!==1||booking[0][10]!=='paid'||booking[0][9]!=='completed'||booking[0][2]!==r[2]||booking[0][8]!==r[4]||cents(booking[0][7])!==Number(r[3]))throw fail(409,'La reserva y el registro financiero deben estar conciliados.');
 if(r[8]!=='pending'||!ref||b.confirmed!==true||rows.some(x=>x[10]===ref))throw fail(409,'Liquidación inválida o referencia duplicada.');
 const business=br.filter(x=>x[0]===r[2]);if(business.length!==1||!businessApproved(business[0]))throw fail(409,'Comercio no activo.');
 const bank=await bankRecord(r[2]);if(!bank||bank.status!=='approved'||bank.revision!==b.bank_revision)throw fail(409,'Revisa la cuenta bancaria aprobada vigente antes de registrar la transferencia.');
 if(cents(b.amount)!==rowSplit(r).net_cents)throw fail(400,'El importe debe coincidir con el saldo registrado.');
 const now=new Date().toISOString();await updateRows('FinancialLedger','I'+i+':M'+i,[['paid',bank.revision,ref,now,p.id]]);
 await notify(business[0][1],'payout_recorded','Liquidación registrada','Se registró una transferencia externa para tu comercio.',r[1]);return {ok:true};
 });
}
