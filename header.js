(() => {
'use strict';
const toggle=document.querySelector('.fc-menu-toggle');
const navigation=document.querySelector('.fc-navigation');
if(!toggle||!navigation)return;

const mobile=matchMedia('(max-width: 1000px)');
const drawer=document.createElement('dialog');
drawer.className='fc-drawer';
drawer.id='menu';
drawer.setAttribute('aria-labelledby','title-menu');
navigation.after(drawer);
toggle.setAttribute('aria-controls',drawer.id);
toggle.setAttribute('aria-haspopup','dialog');
drawer.insertAdjacentHTML('afterbegin',
  '<div class="fc-drawer-head"><h2 id="title-menu">Меню</h2><button type="button" aria-label="Закрыть"><svg width="22" height="22" aria-hidden="true" viewBox="0 0 24 24"><path d="m5 5 14 14M19 5 5 19" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></div>');
const heading=drawer.querySelector('h2');
const close=drawer.querySelector('button');
const services=navigation.querySelector('.fc-mobile-utility');
const portions = services.querySelector('a[href$="#calculator"]');
if (portions) portions.textContent='Сколько раков взять?';
services.insertAdjacentHTML('afterbegin','<strong>О заказе</strong>');
const guides=document.querySelector('.fc-materials nav').cloneNode(true);
guides.removeAttribute('aria-labelledby');
guides.setAttribute('aria-label','Полезные материалы');
guides.className='fc-mobile-utility';
guides.insertAdjacentHTML('afterbegin','<strong>Полезные материалы</strong>');
navigation.append(guides);

// On the full catalogue, keep its filter buttons and their search state.
const header=toggle.closest('.fc-header');
const filters=document.querySelector('#catalog[data-catalog-group=""] #quick-options');
const filterBar=filters?.parentElement;
const sections=filters||navigation.querySelector('.fc-categories').cloneNode(true);
if(!filters){
  sections.removeAttribute('class');
  sections.setAttribute('aria-label','Разделы каталога');
}
function revealSection(){
  if(!mobile.matches)return;
  const active=sections.querySelector('[aria-current],[aria-pressed="true"]');
  if(!active)return;
  const left=active.offsetLeft-sections.scrollLeft;
  if(left<12||left+active.offsetWidth>sections.clientWidth-12)
    sections.scrollLeft=active.offsetLeft-(sections.clientWidth-active.offsetWidth)/2;
}

function openDrawer(trigger,search=false){
  trigger.focus({preventScroll:true});
  drawer.classList.toggle('fc-search-only',search);
  heading.textContent=search?'Поиск по каталогу':'Меню';
  toggle.setAttribute('aria-expanded',String(!search));
  drawer.showModal();
  navigation.scrollTop=0;
  if(search)navigation.querySelector('input').focus();
}
function syncLayout(){
  drawer.close();
  if(mobile.matches){
    drawer.append(navigation);
    sections.classList.add('fc-section-strip');
    header.append(sections);
    requestAnimationFrame(revealSection);
  }else{
    drawer.before(navigation);
    sections.classList.remove('fc-section-strip');
    if(filters)filterBar.prepend(filters);
    else sections.remove();
  }
}
toggle.addEventListener('click',()=>openDrawer(toggle));
close.addEventListener('click',()=>drawer.close());
drawer.addEventListener('close',()=>toggle.setAttribute('aria-expanded','false'));
drawer.addEventListener('click',event=>{
  if(event.target.closest('a')||event.target===drawer)drawer.close();
});
const find=document.querySelector('.fc-find');
find?.addEventListener('click',()=>{
  const field=document.getElementById('catalog-search');
  if(field){
    field.focus({preventScroll:true});
    field.scrollIntoView({block:'center'});
  }else openDrawer(find,true);
});
mobile.addEventListener('change',syncLayout);
syncLayout();
if('ResizeObserver' in window)new ResizeObserver(revealSection).observe(sections);
})();
