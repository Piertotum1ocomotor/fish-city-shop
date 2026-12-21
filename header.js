(() => {
'use strict';
// Build configuration. Only a trusted, same-origin order service enables checkout.
const features=Object.freeze({
  checkoutPath:'',
  suggestions:true,
  comparePacks:true,
  previousOrders:false
});
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const easing='cubic-bezier(.2,.75,.3,1)';
const effects=new Map();
function effect(target,frames,duration){
  effects.get(target)?.cancel();
  if(reduce.matches||!target?.animate)return;
  const animation=target.animate(frames,{duration,easing});
  effects.set(target,animation);
  animation.onfinish=animation.oncancel=()=>{
    if(effects.get(target)===animation)effects.delete(target);
  };
}
function flash(target,duration=160){
  effect(target,[{backgroundColor:'#b8ebf9'},{backgroundColor:'transparent'}],duration);
}
reduce.addEventListener('change',()=>{for(const a of effects.values())a.cancel();effects.clear()});
window.fishCityUI=Object.freeze({features,reduce,easing,effect,flash});

// Keep focus inside the topmost modal, including on browsers that tab to browser chrome.
document.addEventListener('keydown',event=>{
  if(event.key!=='Tab'||event.defaultPrevented)return;
  const modal=document.activeElement.closest('dialog[open]');
  if(!modal)return;
  const items=Array.from(modal.querySelectorAll('a[href],input,select,textarea,button,[tabindex]'))
    .filter(el=>el.tabIndex>=0&&!el.matches(':disabled')&&!el.closest('[inert]')&&el.getClientRects().length);
  if(!items.length)return;
  const first=items[0],last=items.at(-1);
  if(!items.includes(event.target)||event.target===(event.shiftKey?first:last)){
    event.preventDefault();
    (event.shiftKey?last:first).focus();
  }
});
function examples(input){
  const form=input.form, holder=form.classList.contains('quick-search')?form:form.closest('.market-tools');
  const list=document.createElement('div');
  list.className='fc-examples';list.hidden=true;
  list.setAttribute('role','group');list.setAttribute('aria-label','Примеры поиска');
  for(const label of ['Раки на 5 человек','Креветки 16/20']){
    const btn=document.createElement('button');
    btn.textContent=label;btn.type='button';
    btn.addEventListener('click',()=>{
      input.value=label;list.hidden=true;
      form.dataset.example='1';form.requestSubmit();
    });
    list.append(btn);
  }
  // Keep examples next to the form in tab order without changing its label.
  form.after(list);
  const refresh=()=>{list.hidden=Boolean(input.value.trim())};
  input.addEventListener('focus',refresh);
  input.addEventListener('input',refresh);
  form.addEventListener('submit',()=>{list.hidden=true});
  const region=holder===form?form.parentElement:holder;
  region.addEventListener('focusout',e=>{
    if(!list.contains(e.relatedTarget)&&!form.contains(e.relatedTarget)&&!touching)list.hidden=true;
  });
  let touching=false;
  list.addEventListener('pointerdown',()=>{touching=true});
  for(const name of ['pointerup','pointercancel'])document.addEventListener(name,()=>{touching=false});
  document.addEventListener('pointerdown',e=>{
    if(e.target!==input&&!list.contains(e.target))list.hidden=true;
  });
  region.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!list.hidden){
      e.preventDefault();e.stopPropagation();input.focus({preventScroll:true});list.hidden=true;
    }
  });
}
if(features.suggestions)document.querySelectorAll('.fc-navigation .quick-search input,#catalog-search').forEach(examples);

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
drawer.addEventListener('close',()=>{
  toggle.setAttribute('aria-expanded','false');
  const list=navigation.querySelector('.fc-examples');
  if(list)list.hidden=true;
});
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
