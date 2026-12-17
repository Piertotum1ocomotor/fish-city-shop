'use strict';
const BASE='';
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
const hero=document.querySelector('.hero');
const heroScenes=Array.from(document.querySelectorAll('[data-hero-scene]'));
const heroCaptions=Array.from(document.querySelectorAll('[data-hero-caption]'));
const heroCta=document.getElementById('hero-cta');
const heroStatus=document.getElementById('hero-status');
const heroPosition=document.getElementById('hero-position');
const heroItems=[
{cta:'Выбрать раков',href:heroCta.getAttribute('href')},
{cta:'Выбрать рыбу',href:'ryba.html'},
{cta:'Выбрать креветки',href:'krevetki.html'}
];
const unavailableScenes=new Set();
let activeScene=0,requestedScene=0,heroTransition=false,heroTimer,heroMetaTimer,heroEffects=[],heroRun=0,hoverPause=false,focusPause=false,heroReady=false;
const sceneReady=heroScenes.map(async(scene,index)=>{
 const outcomes=await Promise.all(Array.from(scene.querySelectorAll('img')).map(async image=>{
  try{if(image.decode)await image.decode();else if(!image.complete)await new Promise((resolve,reject)=>{image.addEventListener('load',resolve,{once:true});image.addEventListener('error',reject,{once:true});});return image.naturalWidth>0;}catch{return false;}
 }));
 const ready=outcomes.every(Boolean);
 if(!ready)unavailableScenes.add(index);
 return ready;
});
function heroAutoAllowed(){return heroReady&&!hoverPause&&!focusPause&&!document.hidden&&!motionPreference.matches;}
function availableHero(index,direction=1){for(let i=0;i<heroScenes.length;i++){const value=(index+i*direction+heroScenes.length*2)%heroScenes.length;if(!unavailableScenes.has(value))return value;}return activeScene;}
function scheduleHero(){
 clearTimeout(heroTimer);heroTimer=undefined;
 if(heroAutoAllowed())heroTimer=setTimeout(()=>requestHero(availableHero(activeScene+1),false),7000);
}
function heroMetadata(index,announce){
 const item=heroItems[index];heroCta.textContent=item.cta;heroCta.href=item.href;heroPosition.textContent=String(index+1).padStart(2,'0')+' / 03';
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
async function startHero(announce){
 if(heroTransition||requestedScene===activeScene)return;
 heroTransition=true;const token=++heroRun;
 let target=requestedScene;
 let ready=await sceneReady[target];
 while(target!==requestedScene&&token===heroRun){target=requestedScene;ready=await sceneReady[target];}
 if(token!==heroRun)return;
 if(!ready){requestedScene=activeScene;heroTransition=false;heroStatus.textContent='Фотография раздела временно недоступна. Можно открыть каталог продуктов.';scheduleHero();return;}
 if(target===activeScene){heroTransition=false;scheduleHero();return;}
 const from=activeScene,to=target;
 if(motionPreference.matches||!heroScenes[from].animate){settleHero(to,announce);heroTransition=false;if(requestedScene!==activeScene)startHero(announce);return;}
 hero.setAttribute('aria-busy','true');
 scheduleHero();
 requestAnimationFrame(async()=>{
  if(token!==heroRun)return;
  const timing={duration:1100,easing:'ease-in-out',fill:'forwards'};
  const exitText=[{opacity:1},{opacity:0,offset:.48},{opacity:0}];
  const enterText=[{opacity:0},{opacity:0,offset:.52},{opacity:1}];
  heroEffects=[
   heroScenes[from].animate([{opacity:1},{opacity:0}],timing),
   heroScenes[to].animate([{opacity:0},{opacity:1}],timing),
   heroScenes[from].querySelector('.headline').animate(exitText,timing),
   heroScenes[to].querySelector('.headline').animate(enterText,timing),
   heroCaptions[from].animate(exitText,timing),
   heroCaptions[to].animate(enterText,timing)
  ];
  heroMetaTimer=setTimeout(()=>{if(token===heroRun)heroMetadata(to,announce);},550);
  try{await Promise.all(heroEffects.map(effect=>effect.finished));}catch{return;}
  if(token!==heroRun)return;
  clearTimeout(heroMetaTimer);settleHero(to,announce);heroEffects.forEach(effect=>effect.cancel());heroEffects=[];
  heroTransition=false;hero.removeAttribute('aria-busy');
  if(requestedScene!==activeScene)startHero(announce);
  else if(!heroTimer)scheduleHero();
 });
}
function requestHero(index,announce=true){
 requestedScene=availableHero((index+heroScenes.length)%heroScenes.length,index<requestedScene?-1:1);
 if(!heroTransition)startHero(announce);
}
document.querySelector('.hero-prev').addEventListener('click',()=>requestHero(requestedScene-1));
document.querySelector('.hero-next').addEventListener('click',()=>requestHero(requestedScene+1));
hero.addEventListener('pointerenter',event=>{if(event.pointerType!=='touch'){hoverPause=true;scheduleHero();}});
hero.addEventListener('pointerleave',()=>{hoverPause=false;scheduleHero();});
hero.addEventListener('focusin',()=>{focusPause=true;scheduleHero();});
hero.addEventListener('focusout',()=>setTimeout(()=>{focusPause=hero.contains(document.activeElement);scheduleHero();},0));
document.addEventListener('visibilitychange',scheduleHero);
Promise.all(sceneReady).then(()=>{heroReady=true;scheduleHero();});

const orbitItems=[
{title:'Варёные раки',kicker:'ГОТОВО К ПОДАЧЕ',image:'assets/photos/p146.webp',alt:'Варёные раки в деревянной коробке',copy:'Выберите размер и общий вес для ужина или компании.',facts:['5 размеров: от 20–40 г до 100+ г','Цена за килограмм; вес выбирается в карточке'],products:['p7','p9'],cta:'Выбрать варёных раков',href:document.getElementById('orbit-cta').getAttribute('href')},
{title:'Рыба',kicker:'ДЛЯ ДОМАШНЕЙ КУХНИ',image:'assets/photos/p35.webp',alt:'Радужная форель на льду',copy:'Выберите целую рыбу, стейки или филе под свой рецепт.',facts:['Живая, охлаждённая и замороженная рыба','Цена за кг или упаковку указана в карточке'],products:['p35','p52'],cta:'Выбрать рыбу',href:'ryba.html'},
{title:'Камчатский краб',kicker:'ЦЕЛЫЙ КРАБ И КОНЕЧНОСТИ',image:'assets/optimized/crab-cutout.webp',alt:'Целый варёно-мороженый камчатский краб',copy:'В разделе есть целый краб, конечности и салатное мясо.',facts:['Варёно-мороженые продукты','В подборке цена указана за килограмм'],products:['p110','p101'],cta:'Посмотреть краба',href:'products/p110.html'},
{title:'Креветки',kicker:'ВЫБЕРИТЕ КАЛИБР И ФАСОВКУ',image:'assets/photos/p122.webp',alt:'Очищенные креветки на льду',copy:'Сравните калибр, фасовку и способ обработки.',facts:['В подборке калибры 16/20 и 50/70','Упаковки 1 кг и 0,45 кг; цена за упаковку'],products:['p122','p123'],cta:'Выбрать креветки',href:'krevetki.html'},
{title:'Икра',kicker:'К СТОЛУ И В ПОДАРОК',image:'assets/photos/p78.webp',alt:'Икра горбуши Охотоморье',copy:'Красная и чёрная икра. Проверьте объём выбранной банки.',facts:['В подборке банки 110 г и 200 г','Цена указана за одну банку'],products:['p78','p79'],cta:'Выбрать икру',href:'ikra.html'}
];
const orbitButtons=Array.from(document.querySelectorAll('[data-orbit]'));
const orbitWheel=document.querySelector('.orbit-wheel'),orbitPhoto=document.querySelector('.orbit-photo'),orbitImage=document.getElementById('orbit-image'),orbitPanel=document.getElementById('orbit-panel');
const orbitProducts=document.getElementById('orbit-products'),orbitFacts=document.getElementById('orbit-facts');
let orbitIndex=0,wheelTurn=0,orbitEffects=[],allProducts=null,catalogFailed=false;
const priceFormat=new Intl.NumberFormat('ru-BY',{minimumFractionDigits:2,maximumFractionDigits:2});
function renderOrbitProducts(index){
 const item=orbitItems[index];
 if(!allProducts){
  if(index===0&&!catalogFailed)return;
  const message=document.createElement(catalogFailed?'a':'p');message.className='orbit-products-status';
  message.textContent=catalogFailed?'Открыть товары и цены в разделе':'Загружаем товары раздела…';
  if(catalogFailed)message.href=item.href;orbitProducts.replaceChildren(message);return;
 }
 const cards=item.products.map(id=>allProducts.find(product=>product.id===id)).filter(Boolean).map(product=>{
  const link=document.createElement('a');link.className='orbit-product';link.href='products/'+product.id+'.html';
  const image=document.createElement('img');image.src=product.image;image.alt='';image.width=120;image.height=100;image.loading='lazy';
  const copy=document.createElement('span'),name=document.createElement('strong'),price=document.createElement('span'),unit=document.createElement('small');
  name.textContent=product.title;price.className='orbit-product-price';price.textContent=priceFormat.format(product.price)+' BYN ';unit.textContent='/ '+product.unit;price.append(unit);copy.append(name,price);
  if(!product.available){const status=document.createElement('span');status.className='orbit-stock';status.textContent='Сейчас недоступно';copy.append(status);}
  link.append(image,copy);return link;
 });
 orbitProducts.replaceChildren(...cards);
}
fetch('catalog-data.json?v=5b76ad87a3b5').then(response=>{if(!response.ok)throw new Error('catalog');return response.json();}).then(data=>{allProducts=data.products;renderOrbitProducts(orbitIndex);}).catch(()=>{catalogFailed=true;renderOrbitProducts(orbitIndex);});
function chooseOrbit(index,moveFocus=false){
 index=(index+orbitItems.length)%orbitItems.length;
 if(index===orbitIndex){if(moveFocus)orbitButtons[index].focus({preventScroll:true});return;}
 orbitIndex=index;const item=orbitItems[index];
 let delta=(-index*72-wheelTurn)%360;if(delta>180)delta-=360;if(delta<-180)delta+=360;wheelTurn+=delta;
 orbitWheel.style.setProperty('--wheel-turn',wheelTurn+'deg');
 orbitButtons.forEach((button,i)=>{button.setAttribute('aria-selected',String(i===index));button.tabIndex=i===index?0:-1;button.classList.toggle('selected',i===index);});
 orbitImage.src=item.image;orbitImage.alt=item.alt;orbitPhoto.classList.toggle('is-cutout',index===2);
 document.getElementById('orbit-title').textContent=item.title;document.getElementById('orbit-kicker').textContent=item.kicker;document.getElementById('orbit-description').textContent=item.copy;
 orbitFacts.replaceChildren(...item.facts.map(fact=>{const row=document.createElement('li');row.textContent=fact;return row;}));
 renderOrbitProducts(index);
 const link=document.getElementById('orbit-cta');link.href=item.href;link.textContent=item.cta;orbitPanel.setAttribute('aria-labelledby','orbit-tab-'+index);
 orbitEffects.forEach(effect=>effect.cancel());orbitEffects=[];
 if(!motionPreference.matches){
  orbitEffects.push(orbitPhoto.animate([{transform:'rotate(-12deg)',clipPath:'circle(8% at 48% 55%)'},{transform:'rotate(0)',clipPath:'circle(74% at 50% 50%)'}],{duration:800,easing:'ease-in-out'}));
 }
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
 const previous=lastValid;lastValid=count;guests.removeAttribute('aria-invalid');error.textContent='';less.disabled=count===1;more.disabled=count===999;

 for(const [link,weight] of [[sideChoice,count/2],[mainChoice,count]]){link.removeAttribute('aria-disabled');link.href=BASE+'products/'+product+'.html?weight='+weight+'&guests='+count+'&meal='+(link===sideChoice?'side':'main');link.textContent='Выбрать '+format.format(weight)+' кг';}
 sideChoice.setAttribute('aria-label',sideChoice.textContent+' к другим блюдам');mainChoice.setAttribute('aria-label',mainChoice.textContent+' как главное блюдо');
 if(announce)document.getElementById('calc-status').textContent='К другим блюдам — '+format.format(count/2)+' кг. Раки как главное блюдо — '+count+' кг.';
 document.dispatchEvent(new CustomEvent('fishcity:guests',{detail:{count,previous,valid:true}}));
}
guests.addEventListener('input',()=>updateGuests());
less.addEventListener('click',()=>{guests.value=String(Math.max(1,lastValid-1));updateGuests();});
more.addEventListener('click',()=>{guests.value=String(Math.min(999,lastValid+1));updateGuests();});
document.getElementById('guest-form').addEventListener('submit',event=>{event.preventDefault();updateGuests();});
const returningGuests=Number(new URL(location.href).searchParams.get('guests'));
if(Number.isInteger(returningGuests)&&returningGuests>=1&&returningGuests<=999)guests.value=String(returningGuests);
updateGuests(false);
window.addEventListener('pageshow',()=>updateGuests(false));
motionPreference.addEventListener('change',()=>{
 heroRun++;clearTimeout(heroMetaTimer);heroEffects.forEach(effect=>effect.cancel());heroEffects=[];heroTransition=false;hero.removeAttribute('aria-busy');settleHero(availableHero(requestedScene),false);
 orbitEffects.forEach(effect=>effect.cancel());scheduleHero();
});
const categoryNames={raki:'Варёные раки','ohlazhdennaya-ryba':'Охлаждённая рыба',krevetki:'Креветки',ikra:'Икра'};
fetch('products.json?v=9a37502112d0').then(r=>{if(!r.ok)throw new Error('products');return r.json();}).then(products=>{
 const ids=['p7','p35','p122','p78'],grid=document.getElementById('product-grid');
 for(const id of ids){
 const p=products.find(p=>p.id===id);if(!p)continue;
 const a=document.createElement('a');a.className='product';a.href=BASE+'products/'+p.id+'.html';
 const photo=document.createElement('div');photo.className='product-photo';
 const img=document.createElement('img');img.src=p.image;img.alt=p.title;img.width=p.imageWidth;img.height=p.imageHeight;img.loading='lazy';photo.append(img);
 const category=document.createElement('span');category.className='product-category';category.textContent=categoryNames[p.category]||'Fish City';
 const title=document.createElement('h3');title.textContent=p.title;
 const price=document.createElement('p');price.className='product-price';price.textContent=new Intl.NumberFormat('ru-BY',{minimumFractionDigits:2,maximumFractionDigits:2}).format(p.price)+' BYN ';
 const unit=document.createElement('small');unit.textContent='/ '+p.unit;price.append(unit);
 const link=document.createElement('span');link.className='text-link';link.textContent='Выбрать продукт';
 a.append(photo,category,title,price,link);grid.append(a);
 }
}).catch(()=>{const a=document.createElement('a');a.className='button navy';a.href=BASE+'catalog.html';a.textContent='Открыть товары в каталоге';document.getElementById('product-grid').append(a);});
