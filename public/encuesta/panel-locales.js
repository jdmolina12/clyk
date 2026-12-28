import { merchantSteps } from './merchant-schema.js';
import { normalizeLabel } from './schema.js';

const $=id=>document.getElementById(id);
const channels={whatsapp:'WhatsApp',campo:'Presencial',directo:'Enlace directo'};
const localDay=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Panama',year:'numeric',month:'2-digit',day:'2-digit'});
const dateLabel=new Intl.DateTimeFormat('es-PA',{timeZone:'America/Panama',dateStyle:'medium'});
const format=new Intl.NumberFormat('es-PA',{maximumFractionDigits:1});
const fields=merchantSteps.flatMap(s=>s.fields).filter(f=>!['name','email','phone','consent'].includes(f.id));
const charts=['bestDays','worstDays','washTime','priority','acquisition','promotions','loyalty','records','arrivals','challenge','promoInterest','adoption','features','paymentModel','concern','pilot','mainService'];
const filters=['province','area','business','channel','from','to'];
const shareUrl='https://clyk-sigma.vercel.app/encuesta/locales?via=whatsapp';
let rows=[],selected=[],showCount=25;
const node=(t,value,cls)=>{const e=document.createElement(t);if(value!=null)e.textContent=String(value);if(cls)e.className=cls;return e;};
const display=v=>Array.isArray(v)?v.join(' / '):v==null?'—':String(v);
const numbers=(field)=>selected.map(row=>row.answers[field]).filter(Number.isFinite);
const average=a=>a.length?a.reduce((s,n)=>s+n,0)/a.length:null;
const pct=(n,d)=>d?format.format(n/d*100)+'%':'—';
const fmt=v=>v==null?'—':format.format(v);
const agreed=r=>r.answers.consent===true&&(r.email||r.answers.phone);
function notice(id,msg){$(id).textContent=msg;$(id).hidden=!msg;}
function bars(target,entries,base){
  target.replaceChildren(node('p',base?'Respuestas válidas: '+base:'Aún no hay respuestas para este indicador.','muted'));
  if(!base)return;
  for(const [label,count] of entries){
    const line=node('div',null,'bar-row'), meta=node('div',null,'bar-meta'), bar=node('progress');
    meta.append(node('span',label),node('strong',count+' · '+pct(count,base)));
    bar.max=base;bar.value=count;bar.setAttribute('aria-label',label);line.append(meta,bar);target.append(line);
  }
}
function chart(id){
  const counts=new Map();let base=0;
  for(const r of selected){const v=r.answers[id];if(v==null||v===''||(Array.isArray(v)&&!v.length))continue;base++;
    for(const item of [].concat(v))counts.set(item,(counts.get(item)||0)+1);
  }
  const entries=[...counts].sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(String(b[0]),'es'));
  bars($(id),entries,base);
}
function volume(){
  const values=numbers('dailyCars');
  const bands=[['0–5',0,5],['6–10',6,10],['11–20',11,20],['21–40',21,40],['41 o más',41,5000]];
  bars($('volume'),bands.map(([k,min,max])=>[k,values.filter(v=>v>=min&&v<=max).length]),values.length);
}
function renderRecent(){
  const target=$('recent');target.replaceChildren();
  for(const r of selected.slice(0,showCount)){
    const tr=node('tr'), details=node('details'), dl=node('dl');
    details.append(node('summary','Ver respuesta'));
    for(const f of fields)if(Object.hasOwn(r.answers,f.id)){dl.append(node('dt',f.label),node('dd',display(r.answers[f.id])));}
    details.append(dl);
    for(const v of [dateLabel.format(new Date(r.created_at)),r.answers.business,[r.answers.area,r.answers.province].filter(Boolean).join(' · '),display(r.answers.dailyCars),display(r.answers.extraCars),r.answers.pilot,details]){
      const td=node('td');if(v instanceof Node)td.append(v);else td.textContent=v??'—';tr.append(td);
    }target.append(tr);
  }
  if(!selected.length){const tr=node('tr'),td=node('td','No hay respuestas de locales en esta selección.');td.colSpan=7;tr.append(td);target.append(tr);}
  $('view-count').textContent=selected.length?'Mostrando '+Math.min(showCount,selected.length)+' de '+selected.length+' respuestas.':'';
  $('more').hidden=showCount>=selected.length;
}
function render(){
  const [province,area,business,channel,from,to]=filters.map(k=>$(k).value);
  selected=rows.filter(r=>{const a=r.answers,day=localDay.format(new Date(r.created_at));return (!province||a.province===province)&&normalizeLabel(a.area||'').includes(normalizeLabel(area))&&normalizeLabel(a.business||'').includes(normalizeLabel(business))&&(!channel||channel===r.source)&&(!from||day>=from)&&(!to||day<=to);});
  showCount=25;$('selection').textContent=selected.length+' de '+rows.length+' respuestas de locales';
  const daily=numbers('dailyCars'),extra=numbers('extraCars');
  const pilot=selected.filter(r=>r.answers.pilot), ready=pilot.filter(r=>['Confirmar cupos para una prueba','Agendar una conversación'].includes(r.answers.pilot));
  const cards=[
    [fmt(selected.length),'Respuestas de locales','Según los filtros'],
    [fmt(average(daily)),'Autos al día · promedio','n = '+daily.length+' locales con dato'],
    [fmt(average(extra)),'Cupos extra al día · promedio','n = '+extra.length+' locales con dato'],
    [pct(ready.length,pilot.length),'Dispuestos a avanzar','Confirman cupos o quieren conversar']
  ];
  $('kpis').replaceChildren(...cards.map(([v,label,note])=>{const e=node('article',null,'kpi');e.append(node('span',label),node('strong',v),node('small',note));return e;}));
  charts.forEach(chart);volume();renderRecent();
  $('export').disabled=!selected.length;$('contacts').disabled=!selected.some(agreed);
}
function syncProvinces(){const current=$('province').value;$('province').replaceChildren(new Option('Todas',''),...[...new Set(rows.map(r=>r.answers.province).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es')).map(p=>new Option(p,p)));$('province').value=[...$('province').options].some(o=>o.value===current)?current:'';}
async function load(){
  $('refresh').disabled=true;
  try{
    let query=new URLSearchParams({kind:'local'}),collected=[];
    while(true){
      const response=await fetch('/api/survey-admin?'+query,{cache:'no-store'});
      if(response.status===403){$('dashboard').hidden=true;$('refresh').hidden=true;$('gate').hidden=false;$('loading').textContent='Entra con la cuenta propietaria de Clyk para consultar las respuestas de locales.';$('login').hidden=false;return;}
      if(!response.ok)throw Error();
      const page=await response.json();
      if(!Array.isArray(page.rows))throw Error();
      if(page.rows.some(r=>r.answers?.surveyType!=='local'))throw Error('Datos mezclados');
      collected.push(...page.rows);if(page.rows.length<250)break;
      const last=page.rows.at(-1);if(query.get('id')===last.id)throw Error('Cursor inválido');query=new URLSearchParams({kind:'local',before:last.created_at,id:last.id});
    }
    rows=collected;syncProvinces();render();$('gate').hidden=true;$('dashboard').hidden=false;$('refresh').hidden=false;
  }catch{$('gate').hidden=false;$('refresh').hidden=false;$('login').hidden=true;$('loading').textContent='No se pudieron actualizar las respuestas. Selecciona Actualizar datos para reintentar.';}
  finally{$('refresh').disabled=false;}
}
function download(name,data){
  const cell=v=>{const s=v==null?'':String(v);return '"'+(/^[\s\uFEFF]*[=+\-@]/.test(s)?"'"+s:s).replaceAll('"','""')+'"';};
  const url=URL.createObjectURL(new Blob(['\uFEFF'+data.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const a=node('a');a.download=name+'-'+localDay.format(new Date())+'.csv';a.href=url;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('whatsapp').href='https://wa.me/?text='+encodeURIComponent('¿Nos ayudas a conocer cómo funciona tu lavaauto y mejorar Clyk? '+shareUrl);
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(shareUrl);notice('notice','Enlace copiado.');}catch{notice('notice',shareUrl);}};
$('refresh').onclick=load;filters.forEach(id=>$(id).addEventListener('input',render));$('more').onclick=()=>{showCount+=25;renderRecent();};
$('export').onclick=()=>download('clyk-respuestas-locales', [['id','fecha_utc','fecha_panama','canal',...fields.map(f=>f.id)],...selected.map(r=>[r.id,r.created_at,localDay.format(new Date(r.created_at)),channels[r.source],...fields.map(f=>Object.hasOwn(r.answers,f.id)?display(r.answers[f.id]):'')])]);
$('contacts').onclick=()=>download('clyk-contactos-locales-autorizados', [['id_respuesta','fecha_utc','local','nombre','correo','whatsapp'],...selected.filter(agreed).map(r=>[r.id,r.created_at,r.answers.business,r.contact_name,r.email,r.answers.phone])]);
load();
