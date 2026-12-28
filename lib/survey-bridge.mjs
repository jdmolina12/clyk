import {createHmac} from 'node:crypto';
const host='https://clyk-encuesta-panama.super-venus-6304.chatgpt.site';
export async function surveyRequest(method,params={},body){
 const key=process.env.CLYK_SURVEY_BRIDGE;
 if(!key||key.length<40||(process.env.CLYK_SURVEY_STORAGE_ORIGIN||host).replace(/\/$/,'')!==host)throw Error('Configuration');
 const url=new URL(method==='PUT'?'/api/alias':'/api/responses',host);
 if(method!=='PUT'&&params.kind==='local')url.searchParams.set('kind','local');
 if(params.before&&params.id){url.searchParams.set('before',params.before);url.searchParams.set('id',params.id);}
 const time=String(Date.now());
 const proof=createHmac('sha256',key).update(JSON.stringify([time,method,url.pathname,url.search,body||''])).digest('hex');
 return fetch(url.href,{method,body,headers:{'Content-Type':'application/json',Origin:host,'X-Clyk-Time':time,'X-Clyk-Proof':proof},redirect:'error',signal:AbortSignal.timeout(10000)});
}
async function snapshotKind(kind){
 let params={kind};
 const rows=[];
 let aliases=[];
 do{
  const response=await surveyRequest('GET',params);
  if(!response.ok)throw Object.assign(Error('Survey unavailable'),{code:'survey_http_'+response.status,skew:Math.round((Date.now()-Date.parse(response.headers.get('date')))/1000)});
  const page=await response.json();
  if(!Array.isArray(page.rows)||!Array.isArray(page.aliases))throw Error('Survey format');
  if(!params.id)aliases=page.aliases;
  rows.push(...page.rows);
  if(page.rows.length<250)break;
  const last=page.rows.at(-1);
  if(!last.id||!last.created_at||last.id===params.id)throw Error('Invalid cursor');
  params={kind,id:last.id,before:last.created_at};
 }while(true);
 return {rows,aliases};
}

export async function surveySnapshot(){
 const [driver,local]=await Promise.all([snapshotKind('driver'),snapshotKind('local')]);
 return {...driver,locales:local.rows};
}
