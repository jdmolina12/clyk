(() => {
const by=id=>document.getElementById(id),list=by('merchant-list'),form=by('merchant-edit'),status=by('merchant-status'),park=by('merchant-panels');
const admin=new URLSearchParams(location.search).get('admin')==='1';
const states={pending:'Pendiente',active:'Aprobado',rejected:'Rechazado',suspended:'Suspendido'};
const tones={pending:'wait',active:'good',rejected:'bad',suspended:'bad'};
const panels={edit:by('merchant-edit-panel'),services:by('service-panel'),schedules:by('schedule-panel'),bookings:by('merchant-booking-panel'),bank:by('bank-panel')};
let editing='',busy=false,categories=[],active=null;
function el(tag,value,className){const e=document.createElement(tag);e.textContent=value;if(className)e.className=className;return e;}
function button(label,fn){const b=el('button',label);b.type='button';b.addEventListener('click',fn);return b;}
async function api(body){const r=await fetch('/api/account'+(body?'':admin?'?business_admin=1':'?businesses=1'),body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});const d=await r.json();if(!r.ok)throw Error(d.error||'No se pudo completar la operación.');return d;}
function imageUrl(b,kind){return '/api/account?business_image=1&id='+encodeURIComponent(b.id)+'&kind='+kind+'&v='+Date.now();}
function edit(b){editing=b.id;form.elements.category_id.replaceChildren(...categories.map(c=>{const o=el('option',c.name);o.value=c.id;return o;}));for(const k of ['name','description','category_id','province','district','address','phone','email','website'])form.elements[k].value=b[k]||'';by('merchant-images').replaceChildren(images(b));panels.edit.hidden=false;}
const openers={
 edit,
 services:b=>window.dispatchEvent(new CustomEvent('clyk:merchant-services',{detail:b})),
 schedules:b=>window.dispatchEvent(new CustomEvent('clyk:schedules',{detail:b})),
 bookings:b=>window.dispatchEvent(new CustomEvent('clyk:merchant-bookings',{detail:b})),
 bank:b=>window.dispatchEvent(new CustomEvent('clyk:bank',{detail:{business:b,admin}}))
};
function mark(){for(const b of list.querySelectorAll('[data-panel]'))b.setAttribute('aria-expanded',String(!!active&&b.dataset.business===active.id&&b.dataset.panel===active.panel));}
// Los paneles son únicos en la página: vuelven a su sitio antes de abrir otro o de redibujar la lista.
function closePanel(){const was=active;active=null;if(was?.panel==='bank')by('bank-close').click();for(const p of Object.values(panels)){p.hidden=true;park.append(p);}mark();}
function dock(){const host=[...list.querySelectorAll('.merchant-dock')].find(h=>h.dataset.business===active?.id);if(host)host.append(panels[active.panel]);return !!host;}
function toggle(b,panel){
 if(busy)return;
 const same=active?.id===b.id&&active.panel===panel;closePanel();status.textContent='';if(same)return;
 active={id:b.id,panel};dock();openers[panel](b);
 // Cada panel ignora la apertura mientras guarda: no debe quedar bajo otro comercio.
 if(panels[panel].hidden){closePanel();status.textContent='Espera a que termine la operación en curso.';return;}
 mark();
}
async function mutate(body){if(busy)return;busy=true;try{await api(body);closePanel();await load();status.textContent='Cambios guardados.';status.scrollIntoView({block:'center'});}catch(e){status.textContent=e.message;status.scrollIntoView({block:'center'});}finally{busy=false;}}
async function imageUpload(b,kind,file){
 if(busy||!file)return;if(file.size>10*1024*1024){status.textContent='Selecciona una imagen de máximo 10 MB.';return;}
 busy=true;let bitmap;
 try{bitmap=await createImageBitmap(file);const canvas=document.createElement('canvas'),scale=Math.min(1,768/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);const image=canvas.toDataURL('image/jpeg',.8).split(',')[1];await api({action:'business_image',id:b.id,kind,image});await load();status.textContent='Imagen actualizada.';}catch(e){status.textContent=e.message||'No se pudo cargar la imagen.';}finally{bitmap?.close();busy=false;}
}
function images(b){const area=el('div','','merchant-images');for(const [kind,label,has] of [['logo','Logo',b.has_logo],['cover','Portada',b.has_cover]]){const section=el('div','');if(has){const img=document.createElement('img');img.className='merchant-'+kind;img.alt=label;img.src=imageUrl(b,kind);section.append(img);}const field=el('label',(has?'Cambiar ':'Agregar ')+label.toLowerCase());const input=document.createElement('input');input.type='file';input.accept='image/jpeg,image/png,image/webp';input.addEventListener('change',()=>imageUpload(b,kind,input.files[0]));field.append(input);section.append(field);area.append(section);}return area;}
async function inspectIdentity(b,host){
 host.replaceChildren(el('p','Cargando documentación privada…'));
 try{const r=await fetch('/api/account?business_identity=1&id='+encodeURIComponent(b.id),{cache:'no-store'}),d=await r.json();if(!r.ok)throw Error(d.error||'Documentación no disponible.');
 const section=el('div','');section.className='identity-review';
 section.append(el('p','Representante: '+d.representative),el('p','Cédula: '+d.cedula),el('p','RUC: '+d.ruc));
 for(const [key,label] of [['front','Frontal'],['back','Posterior']]){const img=document.createElement('img');img.alt='Cédula · '+label;img.src='data:image/jpeg;base64,'+d[key];section.append(el('strong',label),img);}
 const box=document.createElement('input');box.type='checkbox';const label=el('label','He revisado la identificación y los datos del representante.');label.className='consent';label.prepend(box);section.append(label);
 const approve=button('Aprobar comercio',()=>{if(box.checked&&confirm('¿Aprobar '+b.name+'?'))mutate({action:'business_review',id:b.id,status:'active',identity_reviewed:true});});approve.disabled=true;box.onchange=()=>approve.disabled=!box.checked;
 if(['pending','rejected'].includes(b.status))section.append(approve);
 section.append(button('Cerrar documentación',()=>host.replaceChildren()));host.replaceChildren(section);
 }catch(e){host.replaceChildren(el('p',e.message));}
}
function tabs(b,host){
 const bar=el('nav','','panel-tabs');bar.setAttribute('aria-label','Secciones de '+b.name);
 const entries=admin?[['bank','Datos bancarios']]:[['bookings','Reservas'],['services','Servicios'],['schedules','Horarios'],['edit','Información'],['bank','Datos bancarios']];
 if(admin)bar.append(button('Revisar identificación',()=>{const open=host.querySelector('.private-review');if(open.children.length)open.replaceChildren();else inspectIdentity(b,open);}));
 for(const [panel,label] of entries){const t=button(label,()=>toggle(b,panel));t.dataset.panel=panel;t.dataset.business=b.id;t.setAttribute('aria-expanded','false');t.setAttribute('aria-controls',panels[panel].id);bar.append(t);}
 if(!admin){const a=el('a','Finanzas');a.href='/finanzas?business_id='+encodeURIComponent(b.id);bar.append(a);}
 return bar;
}
function card(b){
 const root=el('article','','merchant-card'),head=el('div','','merchant-head'),text=el('div','','record-text'),host=el('div','','merchant-dock');
 host.dataset.business=b.id;
 if(b.has_logo){const img=document.createElement('img');img.className='merchant-logo';img.alt='';img.src=imageUrl(b,'logo');head.append(img);}
 text.append(el('h2',b.name));
 head.append(text,el('span',states[b.status]||b.status,'badge '+(tones[b.status]||'')));
 root.append(head,el('p',[b.address,b.district,b.province].filter(Boolean).join(' · '),'merchant-contact'),el('p',[b.phone,b.email].filter(Boolean).join(' · '),'merchant-contact'));
 if(b.description)root.append(el('p',b.description,'merchant-about'));
 if(admin){
  host.append(el('div','','private-review'));
  const options=b.status==='pending'?[['Rechazar','rejected']]:b.status==='active'?[['Suspender','suspended']]:b.status==='suspended'?[['Reactivar','active']]:[];
  root.append(tabs(b,host),host);
  if(options.length){const actions=el('div','','review-actions');for(const [label,next] of options){const action=button(label,()=>{if(confirm('¿'+label+' '+b.name+'?'))mutate({action:'business_review',id:b.id,status:next});});action.className='quiet-button';actions.append(action);}root.append(actions);}
 }else root.append(tabs(b,host),host);
 return root;
}
async function load(){
 const d=await api();categories=d.categories||[];
 const businesses=admin?d.businesses.toSorted((a,b)=>(b.status==='pending')-(a.status==='pending')):d.businesses.filter(b=>b.can_manage===true);
 for(const p of Object.values(panels))park.append(p);
 list.replaceChildren(...businesses.map(card));
 if(!businesses.length)list.append(el('p',admin?'No hay solicitudes.':'No tienes comercios aprobados.'));
 if(active){if(dock()){if(active.panel==='edit')by('merchant-images').replaceChildren(images(businesses.find(b=>b.id===active.id)));}else closePanel();}
 mark();
}
if(admin){by('merchant-title').textContent='Solicitudes de comercios';by('merchant-description').textContent='Revisa, aprueba o suspende comercios.';}
by('merchant-cancel').addEventListener('click',closePanel);
by('bank-close').addEventListener('click',()=>{if(active?.panel==='bank'){active=null;mark();}});
form.addEventListener('submit',e=>{e.preventDefault();mutate({...Object.fromEntries(new FormData(form)),action:'business_edit',id:editing});});
load().catch(e=>status.textContent=e.message);
})();
