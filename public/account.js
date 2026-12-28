const register=location.pathname==='/register';const by=id=>document.getElementById(id);const form=by('account-form'),status=by('status');for(const id of ['register-fields','confirmation']){by(id).hidden=!register;by(id).disabled=!register;}by('heading').textContent=register?'Crea tu cuenta':'Iniciar sesión';by('submit').textContent=register?'Crear cuenta':'Iniciar sesión';by(register?'register-tab':'login-tab').setAttribute('aria-current','page');if(register)by('password').autocomplete='new-password';by('forgot-password').hidden=register;for(const id of ['login-tab','register-tab'])if(location.hash)by(id).href+=location.hash;
async function enter(p){if(p.admin_kind==='owner'){const surveyPanel=new URLSearchParams(location.search).get('panel');if(surveyPanel==='survey'||surveyPanel==='survey-local'){location.replace(surveyPanel==='survey-local'?'/encuesta/panel/locales':'/encuesta/panel/conductores');return;}}if(location.hash||location.pathname==='/account.html'){show(p);return;}if(p.is_admin){location.replace('/admin');return;}try{const r=await fetch('/api/account?access=1',{cache:'no-store'});if(r.ok&&(await r.json()).is_merchant){location.replace('/comercios');return;}}catch{}show(p);}
function show(p){by('personal-admin-link').hidden=!p.is_admin;by('verification-status').textContent=p.email_verified?'Correo verificado':'Tu correo aún no está verificado.';by('verification-actions').hidden=p.email_verified;by('verification-status').classList.toggle('verified',p.email_verified);by('profile-photo').hidden=!p.has_photo;if(p.has_photo)by('profile-photo').src='/api/account?photo=1&v='+Date.now();by('guest').hidden=true;by('member').hidden=false;window.dispatchEvent(new Event('clyk:profile-ready'));by('welcome').textContent='Hola, '+p.first_name;by('email').textContent=p.email;by('province').textContent=p.province||'';status.textContent='';form.reset();for(const k of ['first_name','last_name','phone','province'])by('edit-profile').elements[k].value=p[k]||'';}
async function api(body){if(['login','register','reset_password'].includes(body?.action))body.proof=await (await import('/proof.js')).proof(body.action);const r=await fetch('/api/account',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});const data=await r.json().catch(()=>({error:'Servicio no disponible.'}));if(!r.ok){
 const wait=Number(r.headers.get('Retry-After'));
 if(r.status===429&&wait>0){
  const until=new Date(Date.now()+wait*1000);
  throw Error('Límite de intentos. Vuelve a probar a las '+until.toLocaleTimeString('es-PA')+' (hora local).');
 }
 if(r.status===401&& !by('member').hidden){by('member').hidden=true;by('guest').hidden=false;by('profile-photo').removeAttribute('src');}throw new Error(data.error||'No se pudo completar la solicitud.');}return data;}
form.addEventListener('submit',async e=>{e.preventDefault();const b=Object.fromEntries(new FormData(form));if(register&&b.password!==b.confirm){status.textContent='Las contraseñas no coinciden.';return;}delete b.confirm;b.accept=b.accept==='on';b.remember=b.remember==='on';b.action=register?'register':'login';by('submit').disabled=true;status.textContent='Conectando…';try{let d=await api(b);
 if(d.factor){
  const {enroll,options,issued}=d.factor;
  const code=enroll?prompt('Pega tu código de Clyk. Después, elige Crear o Guardar en Google o Windows Hello y confirma con tu PIN o huella.'):undefined;
  if(enroll&&!code)throw Error('Activación cancelada.');
  if(enroll){
   status.textContent='Comprobando el código de activación…';
   await api({action:'factor',factor:{issued,code,check:true}});
  }
  status.textContent=enroll?'Registra tu llave de acceso en este dispositivo.':'Verifica tu identidad con tu llave de acceso.';
  let response;
  try{response=await SimpleWebAuthnBrowser[enroll?'startRegistration':'startAuthentication']({optionsJSON:options});}
  catch{throw Error('La verificación no se completó. Acepta la ventana de Google o Windows Hello y confirma con tu PIN o huella.');}
  status.textContent='Confirmando tu llave con Clyk…';
  d=await api({action:'factor',factor:{response,issued,code}});
 }
 if(d.profile?.is_admin){
  const session=await api();
  if(!session.profile?.is_admin)throw Error('No se pudo abrir la sesión de administrador. Revisa las cookies de Clyk.');
 }
 await enter(d.profile);if(register&&!d.profile.email_verified)status.textContent=d.verificationSent?'Revisa tu bandeja de entrada para verificar tu correo.':'Puedes solicitar tu correo de verificación desde el perfil.';}catch(e){status.textContent=e instanceof TypeError?'No pudimos conectar con Clyk.':e.message;status.scrollIntoView({block:'center'});}finally{by('submit').disabled=false;}});
by('logout').addEventListener('click',async()=>{try{await api({action:'logout'});location.assign('/login');}catch(e){status.textContent=e.message;}});api().then(d=>enter(d.profile)).catch(()=>{});
by('edit-profile').addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget;const b=Object.fromEntries(new FormData(f));b.action='update';const button=f.querySelector('button');button.disabled=true;try{show((await api(b)).profile);status.textContent='Cambios guardados.';}catch(e){status.textContent=e.message;}finally{button.disabled=false;}});

by('photo-form').addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget,button=f.querySelector('button'),file=by('photo-file').files[0];if(!file||file.size>10*1024*1024){status.textContent='Selecciona una imagen de máximo 10 MB.';return;}button.disabled=true;let bitmap;try{bitmap=await createImageBitmap(file);const canvas=document.createElement('canvas'),scale=Math.min(1,768/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);const image=canvas.toDataURL('image/jpeg',0.8).split(',')[1];if(!image||image.length>1398104)throw new Error('La imagen es demasiado grande.');show((await api({action:'photo',image})).profile);f.reset();status.textContent='Foto actualizada.';}catch(err){status.textContent=err.message||'No se pudo cargar la imagen.';}finally{bitmap?.close();button.disabled=false;}});

const resetForm=by('reset-form');
by('forgot-password').addEventListener('click',()=>{resetForm.elements.email.value=form.elements.email.value;form.hidden=true;by('forgot-password').hidden=true;resetForm.hidden=false;by('heading').textContent='Recuperar contraseña';status.textContent='';resetForm.elements.email.focus();});
by('cancel-reset').addEventListener('click',()=>{resetForm.hidden=true;form.hidden=false;by('forgot-password').hidden=false;by('heading').textContent='Iniciar sesión';status.textContent='';});
resetForm.addEventListener('submit',async e=>{e.preventDefault();const button=resetForm.querySelector('button[type=submit]');button.disabled=true;try{await api({action:'reset_password',email:resetForm.elements.email.value});status.textContent='Si el correo está registrado, recibirás un enlace. Revisa también el correo no deseado.';}catch(e){status.textContent=e.message;}finally{button.disabled=false;}});
by('send-verification').addEventListener('click',async()=>{const button=by('send-verification');button.disabled=true;try{const d=await api({action:'verify_email'});if(d.alreadyVerified){show((await api()).profile);status.textContent='Tu correo está verificado.';}else{status.textContent='Correo de verificación enviado. Revisa también el correo no deseado.';}}catch(e){status.textContent=e.message;}finally{button.disabled=false;}});
by('refresh-verification').addEventListener('click',async()=>{const button=by('refresh-verification');button.disabled=true;try{const d=await api();show(d.profile);status.textContent=d.profile.email_verified?'Correo verificado correctamente.':'Todavía no se ha verificado tu correo.';}catch(e){status.textContent=e.message;}finally{button.disabled=false;}});
