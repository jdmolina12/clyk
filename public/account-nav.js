async function refreshAccountNav(){
 const a=document.getElementById('account-nav');if(!a)return;
 const svg=a.querySelector('svg');
 a.querySelector('.account-avatar')?.remove();if(svg)svg.style.display='';
 a.setAttribute('aria-label','Mi cuenta');a.title='Mi cuenta';
 try{
 const r=await fetch('/api/account',{cache:'no-store'});if(!r.ok)return;
 const {profile}=await r.json();if(!profile)return;
 a.setAttribute('aria-label','Mi perfil');a.title='Mi perfil';
 if(!profile.has_photo)return;
 const img=document.createElement('img');img.className='account-avatar';img.alt='';img.decoding='async';
 img.addEventListener('load',()=>{if(svg)svg.style.display='none';img.hidden=false;},{once:true});
 img.addEventListener('error',()=>{img.remove();if(svg)svg.style.display='';},{once:true});
 img.hidden=true;a.append(img);img.src='/api/account?photo=1&v='+Date.now();
 }catch{}
}
refreshAccountNav();
window.addEventListener('pageshow',e=>{if(e.persisted)refreshAccountNav();});
