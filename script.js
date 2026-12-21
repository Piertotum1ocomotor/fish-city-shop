'use strict';
const BASE='';
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
const hero=document.querySelector('.hero');
const heroScenes=Array.from(document.querySelectorAll('[data-hero-scene]'));
const heroCaptions=Array.from(document.querySelectorAll('[data-hero-caption]'));
const heroCta=document.getElementById('hero-cta');
const heroCalculator=document.getElementById('hero-calculator');
const heroStatus=document.getElementById('hero-status');
const heroPosition=document.getElementById('hero-position');
const heroItems=[
{cta:'Выбрать раков',href:heroCta.getAttribute('href'),showCalculator:true},
{cta:'Выбрать рыбу',href:'ryba.html'},
{cta:'Выбрать креветки',href:'krevetki.html'}
];
let activeScene=0,requestedScene=0,heroRun=0;
const stage=hero.querySelector('.hero-stage');
const {effect}=window.fishCityUI;
async function sceneReady(index){
 const images=Array.from(heroScenes[index].querySelectorAll('img'));
 return Promise.all(images.map(img=>{
  if(img.dataset.source&&(!img.getAttribute('src')||(img.complete&&!img.naturalWidth)))img.src=img.dataset.source;
  return img.decode();
 }));
}
function heroMetadata(index,announce){
 const item=heroItems[index];heroCta.textContent=item.cta;heroCta.href=item.href;heroPosition.textContent=String(index+1).padStart(2,'0')+' / 03';
 heroCalculator.hidden=!item.showCalculator;
 heroScenes.forEach((scene,i)=>{scene.inert=i!==index;scene.setAttribute('aria-hidden',String(i!==index));});
 heroCaptions.forEach((caption,i)=>{caption.inert=i!==index;caption.setAttribute('aria-hidden',String(i!==index));});
 if(announce)heroStatus.textContent=item.cta+'. Слайд '+(index+1)+' из 3.';
}
function settleHero(index,announce){
 activeScene=index;
 heroScenes.forEach((scene,i)=>scene.classList.toggle('is-active',i===index));
 heroCaptions.forEach((caption,i)=>caption.classList.toggle('is-active',i===index));
 heroMetadata(index,announce);
}
async function startHero(direction){
 const token=++heroRun;
 const target=requestedScene=(requestedScene+direction+heroScenes.length)%heroScenes.length;
 hero.setAttribute('aria-busy','true');
 try{
  await sceneReady(target);
 }catch{
  if(token!==heroRun)return;
  requestedScene=activeScene;
  hero.removeAttribute('aria-busy');
  heroStatus.textContent='Фото не загрузилось. Попробуйте переключить слайд ещё раз.';
  return;
 }
 if(token!==heroRun)return;
 hero.getAnimations({subtree:true}).filter(a=>a.id==='hero').forEach(a=>a.cancel());
 const changed=activeScene!==target;
 settleHero(target,true);
 hero.removeAttribute('aria-busy');
 if(changed&&!motionPreference.matches){
  for(const el of [heroScenes[target],heroCaptions[target]]){
   const animation=el.animate([{opacity:.7,transform:'translateX('+8*direction+'px)'},{opacity:1,transform:'none'}],
    {duration:240,easing:window.fishCityUI.easing});
   animation.id='hero';
  }
 }
}
hero.querySelector('.hero-prev').onclick=()=>startHero(-1);
hero.querySelector('.hero-next').onclick=()=>startHero(1);
let swipe;
document.addEventListener('pointerdown',event=>{
 if(!event.isPrimary)swipe=null;
},{capture:true,passive:true});
stage.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0||e.target.closest('a,button')||e.clientX<24||e.clientX>=innerWidth-24)return;
 swipe={id:e.pointerId,x:e.clientX,y:e.clientY};
 stage.setPointerCapture(e.pointerId);
});
stage.addEventListener('pointerup',e=>{
 if(!swipe||swipe.id!==e.pointerId)return;
 const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
 swipe=null;
 if(Math.abs(dx)>=36&&Math.abs(dx)>=1.5*Math.abs(dy))startHero(dx<0?1:-1);
});
for(const type of ['pointercancel','lostpointercapture'])stage.addEventListener(type,()=>{swipe=null});
window.addEventListener('blur',()=>{swipe=null});
const orbitItems=[
{title:'Варёные раки',kicker:'ГОТОВО К ПОДАЧЕ',image:'assets/photos/p146.webp',alt:'Варёные раки в деревянной коробке',copy:'Выберите размер и общий вес для ужина или компании.',facts:['5 размеров: от 20–40 г до 100+ г','Цена за килограмм; вес выбирается в карточке'],products:['p7','p9'],cta:'Выбрать варёных раков',href:document.getElementById('orbit-cta').getAttribute('href')},
{title:'Рыба',kicker:'ДЛЯ ДОМАШНЕЙ КУХНИ',image:'assets/photos/p35.webp',alt:'Радужная форель на льду',copy:'Как приготовить радужную форель? Сравните целую рыбу, стейки и филе.',facts:['Живая, охлаждённая и замороженная рыба','Цена за кг или упаковку указана в карточке'],products:['p35','p52'],cta:'Подобрать форель',href:'forel.html'},
{title:'Камчатский краб',kicker:'ЦЕЛЫЙ КРАБ И КОНЕЧНОСТИ',image:'assets/optimized/crab-cutout.webp',alt:'Целый варёно-мороженый камчатский краб',copy:'В разделе есть целый краб, конечности и салатное мясо.',facts:['Варёно-мороженые продукты','В подборке цена указана за килограмм'],products:['p110','p101'],cta:'Выбрать подачу краба',href:'kraby.html'},
{title:'Креветки',kicker:'ВЫБЕРИТЕ КАЛИБР И ФАСОВКУ',image:'assets/photos/p122.webp',alt:'Очищенные креветки на льду',copy:'Сравните калибр, фасовку и способ обработки.',facts:['В подборке калибры 16/20 и 50/70','Цена указана за упаковку'],products:['p122','p123'],showPacks:true,cta:'Выбрать креветки',href:'krevetki.html'},
{title:'Икра',kicker:'К СТОЛУ И В ПОДАРОК',image:'assets/photos/p78.webp',alt:'Икра горбуши Охотоморье',copy:'Какую икру взять на закуску? Сравните горбушу, кету и нерку в банках одного веса.',facts:['В подборке банки 110 г и 200 г','Цена указана за одну банку'],products:['p78','p79'],cta:'Сравнить красную икру',href:'krasnaya-ikra.html'}
];
const orbitButtons=Array.from(document.querySelectorAll('[data-orbit]'));
const orbitWheel=document.querySelector('.orbit-wheel'),orbitPhoto=document.querySelector('.orbit-photo'),orbitImage=document.getElementById('orbit-image'),orbitPanel=document.getElementById('orbit-panel');
const orbitProducts=document.getElementById('orbit-products'),orbitFacts=document.getElementById('orbit-facts');
let orbitIndex=0,wheelTurn=0,orbitRun=0,allProducts=null,catalogFailed=false;
const priceFormat=new Intl.NumberFormat('ru-BY',{minimumFractionDigits:2,maximumFractionDigits:2});
function renderOrbitProducts(index){
 const item=orbitItems[index];
 if(!allProducts){
  if(index===0&&!catalogFailed)return;
  const message=document.createElement(catalogFailed?'a':'p');message.className='orbit-products-status';
  message.textContent=catalogFailed?'Открыть товары и цены в разделе':'Загружаем товары раздела…';
  if(catalogFailed)message.href=item.href;orbitProducts.replaceChildren(message);return;
 }
 const products=item.products.map(id=>allProducts.find(product=>product.id===id)).filter(Boolean);
 if(item.showPacks&&products.length===item.products.length){
  orbitFacts.lastElementChild.textContent='Упаковки '+products.map(p=>p.format).join(' и ')+'. Цена за упаковку';
 }
 const cards=products.map(product=>{
  const link=document.createElement('a');link.className='orbit-product';link.href='products/'+product.id+'.html';
  const image=document.createElement('img');image.src=index===0?product.image:product.image.replace('assets/photos/','assets/small/photos/');image.alt='';image.width=120;image.height=100;image.loading='lazy';
  const copy=document.createElement('span'),name=document.createElement('strong'),price=document.createElement('span'),unit=document.createElement('small');
  name.textContent=product.title;price.className='orbit-product-price';price.textContent=priceFormat.format(product.price)+' BYN ';unit.textContent='/ '+product.unit;price.append(unit);copy.append(name,price);
  if(!product.available){const status=document.createElement('span');status.className='orbit-stock';status.textContent='Сейчас недоступно';copy.append(status);}
  link.append(image,copy);return link;
 });
 orbitProducts.replaceChildren(...cards);
}

function chooseOrbit(index,moveFocus=false){
 index=(index+orbitItems.length)%orbitItems.length;
 if(index===orbitIndex){if(moveFocus)orbitButtons[index].focus({preventScroll:true});return;}
 orbitIndex=index;const item=orbitItems[index];
 let delta=(-index*72-wheelTurn)%360;if(delta>180)delta-=360;if(delta<-180)delta+=360;wheelTurn+=delta;
 orbitWheel.style.setProperty('--wheel-turn',wheelTurn+'deg');
 orbitButtons.forEach((button,i)=>{button.setAttribute('aria-selected',String(i===index));button.tabIndex=i===index?0:-1;button.classList.toggle('selected',i===index);});
 const revision=++orbitRun;
 const image=new Image();
 image.alt=item.alt;
 const source=allProducts?.find(product=>product.image===item.image);
 if(source?.imageFull){
  image.sizes=orbitImage.sizes;
  image.srcset=source.image+' '+source.imageWidth+'w, '+source.imageFull+' '+source.fullWidth+'w';
 }
 image.src=item.image;
 orbitImage.getAnimations().forEach(a=>a.cancel());
 image.decode().then(()=>{
  if(revision!==orbitRun)return;
  orbitImage.srcset=image.srcset;orbitImage.src=image.src;orbitImage.alt=item.alt;
  orbitPhoto.classList.toggle('is-cutout',index===2);
  effect(orbitImage,[{opacity:.45},{opacity:1}],180);
 }).catch(()=>{if(revision===orbitRun){orbitImage.alt='';orbitImage.removeAttribute('srcset');orbitImage.removeAttribute('src')}});

 document.getElementById('orbit-title').textContent=item.title;document.getElementById('orbit-kicker').textContent=item.kicker;document.getElementById('orbit-description').textContent=item.copy;
 orbitFacts.replaceChildren(...item.facts.map(fact=>{const row=document.createElement('li');row.textContent=fact;return row;}));
 renderOrbitProducts(index);
 const link=document.getElementById('orbit-cta');link.href=item.href;link.textContent=item.cta;orbitPanel.setAttribute('aria-labelledby','orbit-tab-'+index);
 if(moveFocus)orbitButtons[index].focus({preventScroll:true});
}
orbitButtons.forEach((button,index)=>{
 button.addEventListener('click',()=>chooseOrbit(index));
 button.addEventListener('keydown',event=>{
  if(event.altKey||event.ctrlKey||event.metaKey)return;
  let next;if(event.key==='ArrowRight'||event.key==='ArrowDown')next=orbitIndex+1;
  if(event.key==='ArrowLeft'||event.key==='ArrowUp')next=orbitIndex-1;
  if(event.key==='Home')next=0;if(event.key==='End')next=orbitItems.length-1;
  if(next!==undefined){event.preventDefault();chooseOrbit(next,true);}
 });
});


const guests=document.getElementById('guests'),error=document.getElementById('guest-error');
const cookingOptions=document.querySelectorAll('#guest-form [data-kind]');
function syncCooking() {
 const live=document.querySelector('#guest-form [data-kind="live"]').getAttribute('aria-pressed')==='true';
 document.getElementById('serving-hint').textContent=live
   ? 'Для домашней варки выберите размер раков и добавьте специи по вкусу.'
   : 'Варим с укропом и сушёным апельсином. Размер раков выберете на следующем шаге.';
 return live?'p6':'p7';
}
for(const option of cookingOptions)option.addEventListener('click',()=>{
 for(const button of cookingOptions)button.setAttribute('aria-pressed',String(button===option));
 updateGuests();
});
const sideChoice=document.getElementById('side-choice'),mainChoice=document.getElementById('main-choice');
const less=document.getElementById('less'),more=document.getElementById('more');
const format=new Intl.NumberFormat('ru-BY',{maximumFractionDigits:1});
let lastValid=4;
function updateGuests(announce=true){
 const product=syncCooking();
 const raw=guests.value.trim(),count=Number(raw),valid=/^\d{1,3}$/.test(raw)&&count>=1&&count<=999;
 if(!valid){
  guests.setAttribute('aria-invalid','true');error.textContent='Укажите целое число от 1 до 999.';for(const link of [sideChoice,mainChoice]){link.removeAttribute('href');link.setAttribute('aria-disabled','true');link.textContent='Выбрать вес';}less.disabled=more.disabled=false;document.getElementById('calc-status').textContent=error.textContent;
  document.dispatchEvent(new CustomEvent('fishcity:guests',{detail:{count:lastValid,previous:lastValid,valid:false}}));return;
 }
 const state={count,kind:product==='p6'?'live':'boiled'};
 const saved=history.state?.fcPortions;
 if(saved?.count!==count||saved?.kind!==state.kind){
  try{history.replaceState({...history.state,fcPortions:state},'')}catch{}
 }
 try{sessionStorage.setItem('fc-portions',JSON.stringify(state))}catch{}
 const previous=announce?lastValid:count;lastValid=count;guests.removeAttribute('aria-invalid');error.textContent='';less.disabled=count===1;more.disabled=count===999;

 for(const [link,weight] of [[sideChoice,count/2],[mainChoice,count]]){link.removeAttribute('aria-disabled');link.href=BASE+'products/'+product+'.html?weight='+weight+'&guests='+count+'&meal='+(link===sideChoice?'side':'main');link.textContent='Выбрать '+format.format(weight)+' кг';}
 sideChoice.setAttribute('aria-label',sideChoice.textContent+' к другим блюдам');mainChoice.setAttribute('aria-label',mainChoice.textContent+' как главное блюдо');
 if(announce)document.getElementById('calc-status').textContent='К другим блюдам — '+format.format(count/2)+' кг. Раки как главное блюдо — '+count+' кг.';
 document.dispatchEvent(new CustomEvent('fishcity:guests',{detail:{count,previous,valid:true,kind:state.kind}}));
}
guests.addEventListener('input',()=>updateGuests());
less.addEventListener('click',()=>{guests.value=String(Math.max(1,lastValid-1));updateGuests();});
more.addEventListener('click',()=>{guests.value=String(Math.min(999,lastValid+1));updateGuests();});
document.getElementById('guest-form').addEventListener('submit',event=>{event.preventDefault();updateGuests();});
function restoreGuests(event){
 const url=new URL(location.href).searchParams;
 const type=performance.getEntriesByType('navigation')[0]?.type;
 const restoring=event?.persisted||type==='reload'||type==='back_forward';
 const valid=n=>Number.isInteger(n)&&n>0&&n<=999;
 let saved=restoring?history.state?.fcPortions:null;
 if(restoring&&!valid(saved?.count)){
  try{saved=JSON.parse(sessionStorage.getItem('fc-portions'))}catch{}
 }
 const number=Number(url.get('guests'));
 const kind=(saved?.kind||url.get('kind')||url.get('preparation')||url.get('type'))==='live'?'live':'boiled';
 guests.value=String(valid(saved?.count)?saved.count:valid(number)?number:4);
 for(const button of cookingOptions)button.setAttribute('aria-pressed',String(button.dataset.kind===kind));
 updateGuests(false);
}
restoreGuests();
window.addEventListener('pageshow',e=>{
 if(e.persisted)restoreGuests(e);else updateGuests(false);
});
motionPreference.addEventListener('change',()=>{
 if(motionPreference.matches)hero.getAnimations({subtree:true}).filter(a=>a.id==='hero').forEach(a=>a.cancel());
});
function displayCatalog({products}){
 if(allProducts===products)return;
 catalogFailed=false;
 allProducts=products;
 renderOrbitProducts(orbitIndex);
}
document.addEventListener('fishcity:catalog',event=>displayCatalog(event.detail));
// Legacy catalogue links redirect before the home widgets initialise.
window.loadFishCatalog?.().then(displayCatalog).catch(()=>{
 catalogFailed=true;
 renderOrbitProducts(orbitIndex);
});
