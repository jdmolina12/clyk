'use strict';
const $=id=>document.getElementById(id), provinces=['Bocas del Toro','Chiriquí','Coclé','Colón','Darién','Herrera','Los Santos','Panamá','Panamá Oeste','Veraguas'];
const icons={home:'<path d="m2 11 10-8 10 8M5 10v11h5v-7h4v7h5V10"/>',offer:'<circle cx="12" cy="12" r="9"/><path d="m8 16 8-8M8 8h1M15 16h1"/>',ticket:'<path d="M5 3h14v18l-3-2-4 2-4-2-3 2ZM8 8h8M8 12h6"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M3 21c0-9 18-9 18 0Z"/>',pin:'<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',wash:'<path d="M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13Z"/>',wheel:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',battery:'<rect x="2" y="6" width="18" height="12" rx="3"/><path d="M22 10v4M11 8l-3 5h5l-2 3"/>',search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>'};
Object.assign(icons,{detail:icons.wash,oil:'<path d="M3 12h13l3-4 3 2-4 7H3zM7 12V8h6"/>',mechanic:'<path d="m14 6 4 4-9 9a3 3 0 0 1-4-4zM14 6a6 6 0 0 1 7-3l-4 4 3 3 4-4"/>',brakes:icons.wheel,paint:'<path d="M3 3h13v7H3zM16 6h4v8h-7v7"/>'});
const icon=n=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(icons[n]||icons.ticket)+'</svg>';
document.querySelectorAll('[data-icon]').forEach(n=>n.innerHTML=icon(n.dataset.icon));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('clyk.proto.'+key))??fallback}catch{return fallback}};
const write=(key,value)=>localStorage.setItem('clyk.proto.'+key,JSON.stringify(value));
const options=(selected='Panamá Oeste')=>provinces.map(p=>'<option'+(p===selected?' selected':'')+'>'+p+'</option>').join('');
const types=serviceTypes, data=demoServices;
const vehicleOptions=(selected='Sedán')=>vehicleTypes.map(t=>'<option'+(t===selected?' selected':'')+'>'+t+'</option>').join('');
$('booking-car').innerHTML=vehicleOptions();
const cash=n=>'$'+Number(n).toFixed(2), day=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Panama',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
let user=null, login=true, category='all', query='', chosen=null, offer=false, toastTimer;
let appDistances;
let appMerchantDistances;
let appLocationRequest = 0;
let appLocationStatus = 'pending';
const appLocateButtons = [...document.querySelectorAll('[data-app-locate]')];
const appManualButtons = [...document.querySelectorAll('[data-app-manual]')];
const appLocationMessages = {
  pending: 'Esperando tu ubicación…',
  nearby: 'Mostrando servicios cercanos.',
  empty: 'Sin servicios de prueba a menos de 20 km.',
  denied: 'Ubicación sin permiso. Puedes elegir una provincia.',
  failed: 'No pudimos obtener tu ubicación. Intenta otra vez o elige una provincia.',
  imprecise: 'La ubicación es imprecisa. Puedes elegir una provincia.',
  unavailable: 'La ubicación no está disponible. Puedes elegir una provincia.',
  manual: 'Buscando por provincia.',
};

function closestAppProvince() {
  if (!appDistances?.size) return '';
  const closestTown = [...appDistances].sort((a, b) => a[1] - b[1])[0][0];
  return data.find(service => service.town === closestTown)?.province ?? '';
}

function renderAppLocation() {
  const selected = closestAppProvince();
  if (selected) $('signup-province').value = selected;
  if (user) $('province').value = selected || user.province;
  const pending = appLocationStatus === 'pending';
  for (const label of document.querySelectorAll('.app-location-message')) {
    label.textContent = appLocationMessages[appLocationStatus];
  }
  for (const button of appLocateButtons) button.disabled = pending;
  for (const button of appManualButtons) button.hidden = !(pending || appDistances);
}

function refreshAppCatalog() {
  renderAppLocation();
  if ($('results')) catalog();
  else if (user && ['ofertas', 'empresas'].includes(routeName())) render();
}

async function useAppLocation() {
  const request = ++appLocationRequest;
  appLocationStatus = 'pending';
  renderAppLocation();
  const location = await readCatalogLocation();
  if (request !== appLocationRequest) return;
  appDistances = location.status === 'nearby'
    ? nearbyCatalogDistances(location, Object.entries(catalogAreaCenters)) : undefined;
  appMerchantDistances = location.status === 'nearby'
    ? nearbyCatalogDistances(location, localBusinesses.map(business => [business.id, business.coordinates])) : undefined;
  appLocationStatus = appDistances?.size === 0 && appMerchantDistances?.size === 0 ? 'empty' : location.status;
  refreshAppCatalog();
}

function useAppProvince() {
  appLocationRequest += 1;
  appDistances = undefined;
  appMerchantDistances = undefined;
  appLocationStatus = 'manual';
  refreshAppCatalog();
}

function visibleAppServices() {
  if (!appDistances) return data.filter(service => service.province === user.province);
  return data.filter(service => appDistances.has(service.town))
    .sort((a, b) => appDistances.get(a.town) - appDistances.get(b.town));
}

const accounts=()=>read('accounts',{}), userKey=k=>user.email+':'+k, mine=(k,d)=>read(userKey(k),d), save=(k,v)=>write(userKey(k),v);
function notify(message){$('toast').textContent=message;$('toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),3000)}
$('signup-province').innerHTML=options();$('province').innerHTML=options();
function authMode(){ $('name-field').hidden=login;$('province-field').hidden=login;$('name').required=!login;$('signup-province').required=!login;$('auth-title').textContent=login?'Iniciar sesión':'Crear cuenta';$('auth-submit').textContent=login?'Iniciar sesión':'Crear cuenta';$('auth-toggle').textContent=login?'Crear cuenta':'Iniciar sesión';$('auth-error').textContent=''}
$('auth-toggle').onclick=()=>{login=!login;authMode()};
$('guest').onclick=()=>{
  user={email:'guest',name:'Invitado',province:read('guestProvince','Panamá Oeste'),guest:true};
  write('session','guest');
  if (location.hash !== '#empresas') location.hash='inicio';
  enter();
};
$('auth-form').onsubmit=e=>{e.preventDefault();const email=$('email').value.trim().toLowerCase(), list=accounts();if(login){if(!Object.hasOwn(list,email)){$('auth-error').textContent='Cuenta no encontrada.';return}user=list[email]}else{if(Object.hasOwn(list,email)){$('auth-error').textContent='Esa cuenta ya existe. Inicia sesión.';return}const name=$('name').value.trim();if(!name){$('auth-error').textContent='Escribe un nombre.';return}user={email,name,province:$('signup-province').value};list[email]=user;write('accounts',list)}write('session',user.email);enter()};
function enter(){ $('auth').hidden=!!user;$('shell').hidden=!user;if(!user){if($('booking').open)$('booking').close();return}$('province').innerHTML=options(user.province);renderAppLocation();route()}
function updateUser(changes){Object.assign(user,changes);if(user.guest){write('guestProvince',user.province);return}const list=accounts();list[user.email]=user;write('accounts',list)}
$('province').onchange=()=>{updateUser({province:$('province').value});useAppProvince()};
$('signup-province').onchange=useAppProvince;
for (const button of appLocateButtons) button.addEventListener('click', useAppLocation);
for (const button of appManualButtons) button.addEventListener('click', () => {
  useAppProvince();
  if (user) $('province').focus();
  else if (!login) $('signup-province').focus();
  else $('guest').focus();
});
const empty=(title,copy,action='Explorar servicios',href='#inicio',symbol='ticket')=>'<div class="empty">'+icon(symbol)+'<h3>'+title+'</h3><a class="cta" href="'+href+'">'+action+'</a></div>';
const routeName=()=>['inicio','ofertas','reservas','perfil','servicios','empresas'].includes(location.hash.slice(1))?location.hash.slice(1):'inicio';
const card=(s,discount=false)=>'<article class="card service-card"><div class="section-head"><span class="service-icon">'+icon(s.id)+'</span><span class="tag">'+(discount?'AHORRA '+cash(s.discount)+' · Demo':'Demo')+'</span></div><h3>'+s.title+'</h3><p>'+esc(s.shop)+' · '+esc(s.town||s.province)+'</p><p>'+s.detail+'</p><small>Duración aprox. '+s.minutes+' min</small><div class="price">'+(discount?'<del>'+cash(s.price)+'</del>':'')+'<strong>Precio demo · '+cash(s.price-(discount?s.discount:0))+'</strong></div><button class="cta" data-book="'+s.key+'" data-discount="'+discount+'">'+(discount?'Usar oferta':'Solicitar servicio')+'</button></article>';
function catalog(){$('catalog-title').textContent=appDistances?'Servicios cerca de ti':'Servicios en '+user.province;const q=query.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();const matches=visibleAppServices().filter(s=>(category==='all'||category===s.id)&&(s.title+' '+s.shop+' '+s.name+' '+s.town).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(q));$('results').innerHTML=matches.length?matches.map(s=>card(s)).join(''):'<div class="empty"><h3>No encontramos resultados</h3><button id="clear-search">Restablecer filtros</button></div>';$('result-count').textContent=matches.length+' servicios';}
function home(r){return (r==='inicio'?'<section class="hero"><div><h1>Tu carro, en buenas manos.</h1><a class="cta" href="#servicios">Explorar servicios</a></div><img src="hero.webp" alt="Vehículo en lavado"></section><section><h2>¿Qué necesita tu carro?</h2><div class="categories">'+types.map(t=>'<button data-category="'+t.id+'"><i>'+icon(t.id)+'</i>'+t.name+'<span aria-hidden="true">→</span></button>').join('')+'</div></section>':'<h1>Explorar servicios</h1>')+'<section id="catalog"><div class="section-head"><h2 id="catalog-title"></h2><small id="result-count"></small></div><div class="searchbar">'+icon('search')+'<input id="search" type="search" placeholder="Busca un servicio o negocio" aria-label="Buscar" value="'+esc(query)+'"></div><div class="filter-row">'+[{id:'all',name:'Todos'},...types].map(t=>'<button data-filter="'+t.id+'" aria-pressed="'+(category===t.id)+'">'+t.name+'</button>').join('')+'</div><div class="service-grid" id="results"></div></section>'}
function history(){const rows=mine('requests',[]);return '<h1>Mis solicitudes</h1><div class="section-head"><h2>Historial</h2><small>'+rows.length+' solicitudes</small></div>'+(rows.length?rows.map(r=>'<article class="card history-card"><div class="section-head"><h3>'+esc(r.title)+'</h3><span class="tag">'+esc(r.status)+'</span></div><p>'+esc(r.shop)+' · '+esc(r.province)+'</p><p>'+esc(r.date)+' · '+esc(r.time)+' · '+esc(r.car)+'</p><strong>'+cash(r.price)+'</strong>'+(r.status==='Pendiente de prueba'?'<div><button data-cancel="'+esc(r.id)+'">Cancelar solicitud</button></div>':'')+'</article>').join(''):empty('Aún no tienes solicitudes',''))+''}
function profile(){const v=mine('vehicle',{type:'Sedán',model:''}),rem=mine('reminder',{days:14,last:''});return '<h1>Mi perfil</h1><div class="profile-grid"><article class="card profile-card"><span class="avatar">'+esc(user.name[0].toUpperCase())+'</span><h2>Mi cuenta</h2><form id="profile-form"><label>Nombre<input name="name" required maxlength="80" value="'+esc(user.name)+'"></label><label>Correo<input readonly value="'+esc(user.guest?'Invitado':user.email)+'"></label><label>Provincia<select name="province">'+options(user.province)+'</select></label><button class="cta">Guardar cambios</button></form></article><article class="card profile-card"><h2>Mi vehículo</h2><form id="vehicle-form"><label>Tipo<select name="type">'+vehicleOptions(v.type)+'</select></label><label>Marca<input name="brand" maxlength="50" value="'+esc(v.brand||"")+'" placeholder="Toyota"></label><label>Modelo<input name="model" maxlength="80" value="'+esc(v.model)+'" placeholder="Corolla"></label><label>Año<input name="year" type="number" min="1950" max="'+(new Date().getFullYear()+1)+'" value="'+esc(v.year||"")+'" placeholder="2024"></label><label>Color<input name="color" maxlength="30" value="'+esc(v.color||"")+'" placeholder="Blanco"></label><button class="cta">Guardar vehículo</button></form></article><article class="card profile-card"><h2>Recordatorio de lavado</h2><form id="reminder-form"><label>Frecuencia en días<input name="days" type="number" min="1" max="365" required value="'+esc(rem.days)+'"></label><label>Último lavado<input type="date" name="last" max="'+day(new Date())+'" value="'+esc(rem.last)+'"></label><button class="cta">Guardar recordatorio</button></form><p class="muted">'+(rem.last?'Próximo lavado: '+day(new Date(new Date(rem.last+'T12:00:00-05:00').getTime()+rem.days*86400000)):'Sin fecha registrada')+'</p></article><article class="card profile-card"><h2>Ayuda y sesión</h2>'+(user.guest?'<button class="cta" id="guest-register">Crear cuenta</button><button id="logout">Iniciar sesión</button>':'<button id="logout">Cerrar sesión</button>')+'</article></div>'}
function render() {
  if (!user) return;
  const route = routeName();
  const page = $('page');
  if (route === 'empresas') {
    renderAppCompanies(page, user.province, appMerchantDistances);
  } else {
    page.innerHTML = route === 'inicio' || route === 'servicios' ? home(route)
      : route === 'ofertas' ? '<h1>Ofertas para tu carro</h1><p class="muted">'+(appDistances?'Ofertas cerca de ti.':'Ofertas en '+esc(user.province)+'.')+'</p><div class="offer-grid">'+visibleAppServices().filter(service=>service.discount).map(service=>card(service,true)).join('')+'</div>'
      : route === 'reservas' ? history() : profile();
    if ($('results')) catalog();
  }
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === '#' + route || (route === 'servicios' && link.hash === '#inicio')) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  }
}
function route(){if(!user)return;render();window.scrollTo(0,0)}
window.addEventListener('hashchange',route);
$('page').addEventListener('input',e=>{if(e.target.id==='search'){query=e.target.value;catalog()}});
$('page').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.category){category=b.dataset.category;query='';if(routeName()==='servicios')render();else location.hash='servicios'}if(b.dataset.filter){category=b.dataset.filter;render()}if(b.id==='clear-search'){category='all';query='';render()}if(b.dataset.book){chosen=data.find(s=>s.key===b.dataset.book);offer=b.dataset.discount==='true';$('booking-summary').textContent=chosen.title+' · '+chosen.shop+' · '+chosen.province;$('booking-car').value=mine('vehicle',{type:'Sedán'}).type;const today=day(new Date());$('booking-date').min=today;$('booking-date').value=day(new Date(Date.now()+86400000));updateTotal();$('booking').showModal()}if(b.dataset.cancel){save('requests',mine('requests',[]).map(r=>r.id===b.dataset.cancel?{...r,status:'Cancelada'}:r));render();notify('Solicitud cancelada')}if(b.id==='guest-register'){write('session',null);user=null;login=false;authMode();$('auth-form').reset();enter()}if(b.id==='logout'){write('session',null);user=null;query='';category='all';login=true;authMode();$('auth-form').reset();enter()}});
$('page').addEventListener('submit',e=>{e.preventDefault();const f=new FormData(e.target);if(e.target.id==='profile-form'){const name=String(f.get('name')).trim();if(!name){notify('Escribe un nombre');return}updateUser({name,province:f.get('province')});useAppProvince()}else if(e.target.id==='vehicle-form')save('vehicle',{type:f.get('type'),brand:f.get('brand'),model:f.get('model'),year:f.get('year'),color:f.get('color')});else if(e.target.id==='reminder-form')save('reminder',{days:Number(f.get('days')),last:f.get('last')});else return;render();notify('Cambios guardados')});
function total(){return chosen.price+(['SUV','Crossover','Pickup','Minivan','Van','Microbús','Camión liviano','Camión pesado'].includes($('booking-car').value)&&chosen.id==='wash'?2:0)-(offer?chosen.discount:0)}
function updateTotal(){$('booking-total').textContent='Total estimado: '+cash(total())}
$('booking-car').onchange=updateTotal;$('close-booking').onclick=()=>$('booking').close();
$('booking-form').onsubmit=e=>{e.preventDefault();if(!user||!chosen)return;const date=$('booking-date').value,time=$('booking-time').value;if(new Date(date+'T'+time+':00-05:00')<=new Date()){notify('Selecciona un horario futuro');return}const rows=mine('requests',[]);if(rows.some(r=>r.key===chosen.key&&r.date===date&&r.time===time&&r.status==='Pendiente de prueba')){notify('Ya tienes una solicitud para ese horario');return}save('requests',[{id:crypto.randomUUID(),key:chosen.key,title:chosen.title,shop:chosen.shop,province:chosen.province,car:$('booking-car').value,date,time,price:total(),status:'Pendiente de prueba'},...rows]);$('booking').close();location.hash='reservas';render();notify('Solicitud guardada')};
const session=read('session',null);if(session==='guest')user={email:'guest',name:'Invitado',province:read('guestProvince','Panamá Oeste'),guest:true};else if(session&&Object.hasOwn(accounts(),session))user=accounts()[session];authMode();enter();
useAppLocation();
