(() => {
'use strict';
const header=document.querySelector('[data-fc-header]');
if(!header)return;
const toggle=header.querySelector('.fc-menu-toggle');
const navigation=header.querySelector('.fc-navigation');
const mobile=matchMedia('(max-width: 1000px)');
function setOpen(open,returnFocus=false){
 const expanded=mobile.matches&&open;
 header.classList.toggle('fc-is-open',expanded);
 toggle.setAttribute('aria-expanded',String(expanded));
 navigation.inert=mobile.matches&&!expanded;
 if(mobile.matches)navigation.setAttribute('aria-hidden',String(!expanded));
 else navigation.removeAttribute('aria-hidden');
 if(returnFocus&&mobile.matches)toggle.focus();
}
toggle.addEventListener('click',()=>setOpen(toggle.getAttribute('aria-expanded')!=='true'));
navigation.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>setOpen(false)));
header.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&toggle.getAttribute('aria-expanded')==='true'){
 event.preventDefault();setOpen(false,true);
 }
});
header.addEventListener('focusout',()=>setTimeout(()=>{
 if(mobile.matches&&!header.contains(document.activeElement))setOpen(false);
},0));
document.addEventListener('pointerdown',event=>{
 if(mobile.matches&&!header.contains(event.target))setOpen(false);
});
header.querySelector('.fc-find')?.addEventListener('click',()=>{
 const field=document.getElementById('catalog-search');
 if(field){
   setOpen(false);
   field.focus({preventScroll:true});field.scrollIntoView({block:'center'});
 }else{
   setOpen(true);
   navigation.querySelector('.quick-search input')?.focus();
 }
});
mobile.addEventListener('change',()=>setOpen(false));
setOpen(false);
})();