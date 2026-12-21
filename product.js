// Common product page. The catalogue and the order drawer own SKU, pricing and cart state.
(() => {
  'use strict';
  const all = sel => Array.from(document.querySelectorAll(sel));
  const byId = id => document.getElementById(id);
  const page = document.querySelector('.product-view');
  const zoom = byId('zoom'), shots = byId('shots');
  let index = 0;

  function slide(n){
    const count = shots.children.length;
    index = (n + count) % count;
    const img = shots.children[index].querySelector('img');
    byId('full').src = img.dataset.full || img.src;
    byId('full').alt = img.alt;
    byId('photo-title').textContent = img.alt;
    byId('photo-n').textContent = count > 1 ? (index+1)+' / '+count : '';
  }
  all('[data-large]').forEach(b=>b.onclick=()=>{slide(+b.dataset.large);zoom.showModal()});
  all('[data-slide]').forEach(b=>{
    b.hidden = shots.children.length === 1;
    b.onclick = ()=>slide(index+Number(b.dataset.slide));
  });
  zoom.onkeydown=e=>{if(e.key==='ArrowRight')slide(index+1);if(e.key==='ArrowLeft')slide(index-1)};
  let x=0;
  zoom.ontouchstart=e=>x=e.touches[0].clientX;
  zoom.ontouchend=e=>{const dx=x-e.changedTouches[0].clientX;if(Math.abs(dx)>45)slide(index+Math.sign(dx))};
  const dots=all('[data-dot]');
  if(page.classList.contains('album')){
    dots.forEach((dot,i)=>{
      const thumb=document.createElement('img');
      thumb.src=shots.children[i].querySelector('img').src.replace('/assets/photos/','/assets/small/photos/');
      thumb.loading='lazy';thumb.alt='';dot.append(thumb);
    });
  }
  dots.forEach((d,k)=>d.onclick=()=>shots.scrollTo({left:k*(shots.clientWidth+10),behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'}));
  shots.onscroll=()=>dots.forEach((d,k)=>d.setAttribute('aria-pressed',String(k===Math.round(shots.scrollLeft/(shots.clientWidth+10)))));
  all('[data-dismiss]').forEach(el=>el.onclick=()=>el.closest('dialog').close());
  all('dialog').forEach(d=>d.addEventListener('click',e=>{
    const r=d.getBoundingClientRect();
    if(e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))d.close();
  }));
  all('[data-open]').forEach(el=>el.onclick=()=>{
    el.closest('dialog')?.close();
    byId(el.dataset.open).showModal();
  });
  // Remember edits even when the catalog is slow or has to be retried.
  const input=byId('quantity');
  let edited=false, selectedRoe='';
  if(input)input.oninput=()=>{edited=true};
  const roeButtons=all('[data-roe]');
  roeButtons.forEach(b=>b.onclick=()=>{
    selectedRoe=b.dataset.roe;
    roeButtons.forEach(option=>option.setAttribute('aria-pressed',String(option===b)));
  });
  const waiting=all('#weight button,.extra,.save,[data-open="calc"],[data-open="compare"],#plan-open,[data-region]');
  waiting.forEach(b=>b.disabled=true);
  byId('purchase-options').disabled=false;

  document.addEventListener('fishcity:ready', event => {
    waiting.forEach(b=>b.disabled=false);
    const {productFor,countUnit,stepFor,readQuantity,rangeCents,selectedWeight,maxQuantity,
      sizeOf,portion,fishEstimate,currency,decimal,variantKey,roeOptions,node,button,imageFor,
      quantityOf,setOrderQuantity,openOrder,orderDialog,siteRoot,zones,zoneId,isPickup,chooseZone}=event.detail;
    let current=productFor(page.dataset.productPurchase);
    const isCray=page.classList.contains('cray');
    const params=new URL(location.href).searchParams;
    const sizes=all('.size').map(el=>productFor(el.dataset.id));
    const names=['Мелкие','Средние','Крупные','Отборные','Королевские'];
    const num=n=>decimal.format(n);
    const money=n=>(Number.isInteger(n)?num(n):currency.format(n))+' BYN';
    const plural=(n,words)=>words[({one:0,few:1,many:2})[new Intl.PluralRules('ru').select(n)]??2];
    const amount=(p,w)=>{
      const n=Number(p.details.match(/~(\d+)/)[1])*w;
      return '≈ '+(n%1 ? Math.floor(n)+'–'+Math.ceil(n) : n)+' '+plural(Math.ceil(n),['рак','рака','раков']);
    };
    function total(product,q){
      const range=rangeCents(product,q);
      if(!range)return '';
      if(product.fish)return fishEstimate(product,q);
      const [lo,hi]=range;
      if(hi===null)return 'от '+money(lo/100);
      return lo===hi ? money(lo/100) : currency.format(lo/100)+'–'+currency.format(hi/100)+' BYN';
    }
    function region(){
      const id=zoneId();
      byId('place').textContent=id==='minsk'?'Минск':'Беларусь';
      byId('delivery-note').textContent=zones[id].copy;
      const glance=byId('delivery-glance');
      if(glance)glance.textContent=id==='minsk'?'В пределах МКАД · от 15 BYN · до 2 часов с оформления':'По Беларуси · от 20 BYN · дату согласуем';
      const hint=page.querySelector('.spice-hint');
      if(hint)hint.hidden=!isPickup()||!byId('spice-option')?.checked;
      byId('shipping-price').textContent='от '+zones[id].fee+' BYN';
      all('[data-region]').forEach(b=>b.setAttribute('aria-pressed',String(id===b.dataset.region)));
    }
    all('[data-region]').forEach(b=>b.onclick=()=>chooseZone(b.dataset.region));
    document.addEventListener('fishcity:zonechange',region);
    region();
    const heart=document.querySelector('.save');
    const lovedKey=()=>'fish-city-shop-loved-'+current.id;
    let timer;
    const loved=new Map();
    function stateHeart(){
      let yes=loved.get(current.id);
      if(yes===undefined)try{yes=localStorage.getItem(lovedKey())==='yes'}catch{}
      heart.setAttribute('aria-pressed',String(Boolean(yes)));
      heart.setAttribute('aria-label',yes?'Убрать из избранного':'Добавить в избранное');
      heart.title=heart.getAttribute('aria-label');
    }
    function toast(msg){
      const t=byId('toast');t.textContent=msg;t.classList.add('show');
      clearTimeout(timer);timer=setTimeout(()=>t.classList.remove('show'),2250);
    }
    heart.onclick=()=>{
      const yes=heart.getAttribute('aria-pressed')!=='true';
      loved.set(current.id,yes);stateHeart();
      try{if(yes)localStorage.setItem(lovedKey(),'yes');else localStorage.removeItem(lovedKey())}catch{}
      toast(yes?'Добавлено в избранное':'Удалено из избранного');
    };
    stateHeart();
    // Keep each boiled size's recommendations in sync with the selected SKU.
    const shelves=new Map();
    if(byId('extras'))shelves.set(current.id,byId('extras'));
    all('template[data-pair-for]').forEach(t=>{
      shelves.set(t.dataset.pairFor,t.content.firstElementChild);
      t.remove();
    });
    function wireShelf(section){
      const track=section.querySelector('.recs'), controls=section.querySelector('.pair-controls');
      if(!controls)return;
      const [prev,next]=controls.querySelectorAll('button');
      function sync(){
        const max=track.scrollWidth-track.clientWidth;
        controls.hidden=max<2;
        prev.disabled=track.scrollLeft<=1;
        next.disabled=track.scrollLeft>=max-1;
      }
      for(const arrow of [prev,next]){
        arrow.onclick=()=>{
          const [a,b]=track.children;
          track.scrollBy({left:Number(arrow.dataset.dir)*(b.offsetLeft-a.offsetLeft),
            behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
        };
      }
      track.addEventListener('scroll',sync,{passive:true});
      if(window.ResizeObserver)new ResizeObserver(sync).observe(track);
      else window.addEventListener('resize',sync);
      sync();
    }
    const picker=byId('extra-weight'), qty=byId('extra-qty'), confirm=byId('extra-add');
    const down=byId('extra-minus'),up=byId('extra-plus');
    let source, selected;
    function showWeight(value,typing=false){
      if(!typing)qty.value=num(value);
      const invalid=value===null;
      qty.setAttribute('aria-invalid',String(invalid));
      byId('extra-error').textContent=invalid?'От 0,5 до 999 кг с шагом 0,5 кг.':'';
      down.disabled=invalid||value<=stepFor(selected);
      up.disabled=invalid||value>=maxQuantity;
      confirm.disabled=invalid;
      const saved=quantityOf(selected.id);
      byId('extra-action').textContent=saved===value?'В корзине':saved?'Обновить':'В корзину';
      byId('extra-cost').textContent=invalid?'':total(selected,value);
    }
    qty.oninput=()=>showWeight(readQuantity(qty.value,'кг'),true);
    qty.onfocus=()=>qty.select();
    down.onclick=()=>showWeight(readQuantity(qty.value,'кг')-stepFor(selected));
    up.onclick=()=>showWeight(readQuantity(qty.value,'кг')+stepFor(selected));
    confirm.onclick=()=>{
      const value=readQuantity(qty.value,'кг');
      if(!selected?.available||!value)return;
      if(value!==quantityOf(selected.id))setOrderQuantity(selected.id,value);
      picker.close();
      openOrder(source);
    };
    qty.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();confirm.click()}};
    function markExtras(){
      for(const el of all('.extra')){
        const product=productFor(el.dataset.extra);
        if(!product?.available||roeOptions.has(product.id)){el.hidden=true;continue}
        const saved=quantityOf(product.id);
        el.classList.toggle('chosen',Boolean(saved));
        if(countUnit(product)==='кг'){
          el.textContent=saved?num(saved)+' кг · Изменить':'Выбрать вес';
          el.title=el.textContent;
        }else{
          const use=el.querySelector('use');
          use.setAttribute('href',saved?'#ic-check':'#ic-plus');
          el.title=saved?'Открыть корзину':'Добавить 1 '+countUnit(product);
        }
        el.setAttribute('aria-label',el.title+' · '+product.title);
      }
    }
    for(const shelf of shelves.values())wireShelf(shelf);
    markExtras();
    document.addEventListener('fishcity:orderchange',markExtras);
    document.addEventListener('click',e=>{
      const el=e.target.closest('button.extra');
      if(!el)return;
      const product=productFor(el.dataset.extra);
      if(!product?.available||roeOptions.has(product.id))return;
      const saved=quantityOf(product.id);
      if(countUnit(product)==='кг'){
        source=el;
        selected=product;
        const card=el.closest('article');
        byId('extra-name').textContent=card.querySelector('h3').textContent;
        byId('extra-price').textContent=money(product.price)+' / кг';
        byId('extra-photo').src=card.querySelector('img').src;
        showWeight(saved||stepFor(selected));
        picker.showModal();
        return;
      }
      if(!saved)setOrderQuantity(product.id,1);
      openOrder(el);
    });
    if(!current?.available){
      all('.buy,.portions,.chips,.spices').forEach(el=>el.hidden=true);
      return;
    }
    const types=roeOptions.get(current.id);
    const requestedRoe=selectedRoe||params.get('roe');
    let type=types?.includes(requestedRoe)?requestedRoe:types?.find(t=>quantityOf(variantKey(current.id,t)))||'';
    const key=()=>variantKey(current.id,type);
    const unit=countUnit(current), step=stepFor(current);
    const add=byId('add'), buy=byId('buy'), spice=byId('spice-option');
    let weight=(isCray&&selectedWeight)||readQuantity(params.get('qty')||'',unit)||quantityOf(key())||(isCray?2:1);
    let lastSaved=quantityOf(key()), announceTimer;
    const calcPlan=()=>{
      const people=Number(params.get('guests')), meal=params.get('meal');
      return Number.isInteger(people)&&people>0&&people<=999&&['side','main'].includes(meal)&&
        weight===people*(meal==='main'?1:.5);
    };
    let wantSpice=Boolean(spice?.checked);
    const spiceAdded=byId('spice-added'), spiceHint=page.querySelector('.spice-hint');
    if(spiceAdded)spiceAdded.querySelector('button').onclick=e=>openOrder(e.currentTarget);
    function showSpice(){
      const count=quantityOf('p16')||0;
      spice.closest('label').hidden=!!count;
      spiceAdded.hidden=!count;
      if(count){
        wantSpice=false;
        spiceAdded.querySelector('span').textContent='Специи в корзине · '+count+' уп.';
      }
      spice.checked=wantSpice;
      spiceHint.hidden=!isPickup()||!wantSpice;
      spiceHint.textContent='Вы выбрали самовывоз. Если добавите специи, понадобится доставка или согласование по телефону.';
    }
    input.inputMode=unit==='кг'?'decimal':'numeric';
    input.setAttribute('aria-describedby','quantity-error');
    byId('unit').textContent=unit;
    if(current.fish)byId('quantity-label').textContent='Количество рыб';
    if(current.unit==='шт.'&&current.category==='ikra')byId('quantity-label').textContent='Количество банок';
    if(current.category==='podarochnye-nabory')byId('quantity-label').textContent='Количество наборов';
    function updateURL(){
      const url = new URL(location.href);
      url.pathname = new URL('products/'+current.id+'.html',siteRoot).pathname;
      if(isCray){
        url.searchParams.set('weight',String(weight));
        for(const k of ['guests','meal']){
          if(calcPlan())url.searchParams.set(k,params.get(k));
          else url.searchParams.delete(k);
        }
      }
      else if(params.has('qty'))url.searchParams.set('qty',weight);
      if(type)url.searchParams.set('roe',type);
      history.replaceState(history.state,'',url);
    }
    function updateCrayfishDetails(p,tab){
      const size=sizeOf(p).weight;
      byId('name').querySelector('span').textContent=size;
      const name=byId('name').textContent;
      document.querySelector('.crumbs span').textContent=name;
      byId('cray-description').replaceChildren(...p.description.split('\n').filter(Boolean).map(t=>node('p','',t)));
      const schema=byId('fc-schema');
      if(!schema)return;
      const data=JSON.parse(schema.textContent);
      const entity=type=>data['@graph'].find(entry=>entry['@type']===type);
      const base=entity('WebSite').url, url=base+'products/'+p.id+'.html';
      const item=entity('Product'), doc=entity('ItemPage'), trail=entity('BreadcrumbList');
      document.querySelector('link[rel="canonical"]').href=url;
      for(const [field,value] of Object.entries({url,title:tab.dataset.title,description:tab.dataset.meta,image:base+(p.imageFull||p.image)})){
        document.querySelector('meta[property="og:'+field+'"]').content=value;
      }
      Object.assign(item,{'@id':url+'#product',url,sku:p.id,size,
        name,description:p.description.replaceAll('\n',' '),
        image:[base+(p.imageFull||p.image),...item.image.slice(1)]});
      const group=item.isVariantOf;
      group.hasVariant=group.hasVariant.map(v=>v.url===url?{'@id':item['@id'],url}:{url:v.url});
      item.offers.url=url;
      item.offers.price=item.offers.priceSpecification.price=p.price;
      trail['@id']=url+'#breadcrumbs';
      Object.assign(trail.itemListElement.at(-1),{item:url,name});
      Object.assign(doc,{'@id':url+'#page',url,name:tab.dataset.title,description:tab.dataset.meta});
      doc.mainEntity['@id']=item['@id'];
      doc.breadcrumb['@id']=trail['@id'];
      schema.textContent=JSON.stringify(data);
    }
    function switchSize(p){
      current=p;lastSaved=quantityOf(key());
      page.dataset.productPurchase=current.id;
      document.dispatchEvent(new Event('fishcity:view'));
      const shelf=shelves.get(current.id);
      if(shelf&&shelf!==byId('extras')){
        byId('extras')?.replaceWith(shelf);
        shelf.querySelector('.recs').scrollLeft=0;
        markExtras();
      }
      const tab=page.querySelector('.size[data-id="'+current.id+'"]');
      document.title=tab.dataset.title;
      document.querySelector('meta[name="description"]').content=tab.dataset.meta;
      updateCrayfishDetails(current,tab);
      updateURL();render();
    }
    function renderBundle(){
      const b=byId('bundle');
      b.replaceChildren();b.hidden=true;
      if(current.id!=='p7'||![.5,1].includes(weight))return;
      const box=productFor(weight===1?'p149':'p148');
      if(!box?.available)return;
      const pic=node('a','');pic.href=box.id+'.html';
      const image=imageFor(box,'');image.alt=box.title;pic.append(image);
      const copy=node('div','');
      const replace=quantityOf(current.id)===weight;
      const delta=rangeCents(box,1)[0]-rangeCents(current,weight)[0];
      const action=replace?'Заменить на бокс за ':quantityOf(box.id)?'Бокс в корзине · ':'Выбрать бокс за ';
      copy.append(node('p','',num(weight)+' кг раков S, деревянный бокс и две бутылки. '+(delta>0?'Доплата '+money(delta/100)+'.':'')),
        button('',action+money(box.price),()=>{
          if(replace){
            const qty=quantityOf(box.id)||0;
            if(qty>=maxQuantity){toast('В корзине уже максимальное число боксов');return}
            setOrderQuantity(current.id,0);setOrderQuantity(box.id,qty+1);
          }else if(!quantityOf(box.id))setOrderQuantity(box.id,1);
          openOrder(add);
        }));
      b.append(pic,copy);b.hidden=false;
    }
    function amountLabel(){
      if(isCray)return amount(current,weight);
      if(current.fish)return weight===1||current.fish[0]===null?'':'Общий вес '+portion(current,weight);
      const match=current.format.match(/^(\d+(?:[.,]\d+)?)\s*(кг|г)$/);
      if(unit!=='кг'&&match){
        const g=Number(match[1].replace(',','.'))*(match[2]==='кг'?1000:1)*weight;
        return g>=1000?num(g/1000)+' кг':num(g)+' г';
      }
      return unit==='кг'?'Шаг 0,5 кг':'';
    }
    function render(keepText=false){
      const saved=quantityOf(key());
      stateHeart();
      if(isCray){
        all('.size').forEach(b=>{
          b.setAttribute('aria-current',b.dataset.id===current.id?'page':'false');
          const url=new URL(b.dataset.id+'.html',location.href);
          url.search=location.search;
          url.searchParams.set('weight',weight);
          b.href=url.href;
        });
        const img=byId('grade-photo');
        const src=new URL(current.image,siteRoot).href;
        if(img.src!==src)img.src=src;
        img.parentElement.style.setProperty('--grade-image','url("'+src+'")');
        img.classList.toggle('largest',sizes.indexOf(current)===4);
        img.dataset.full=new URL(current.imageFull || current.image,siteRoot).href;
        img.width=current.imageWidth;
        img.height=current.imageHeight;
        img.alt=names[sizes.indexOf(current)]+' раки, '+sizeOf(current).weight;
        img.parentElement.setAttribute('aria-label','Увеличить фото · '+img.alt);
        byId('size-fact').textContent=sizeOf(current).weight;
        byId('count-fact').textContent=sizeOf(current).count;
        byId('serves').textContent=weight===.5?'На одного к другим блюдам':weight===1?'На одного или двоих':'На '+Math.ceil(weight)+'–'+weight*2+' человек';
        if(spice){
          showSpice();
          const url=new URL('products/p'+(+current.id.slice(1)+1)+'.html',siteRoot);
          url.searchParams.set('weight',weight);byId('cooked').href=url.href;
        }
      }
      all('[data-variant]').forEach(a=>{
        const url=new URL(a.dataset.variant+'.html',location.href);
        url.search=location.search;
        if(weight!==1)url.searchParams.set('qty',weight);else url.searchParams.delete('qty');
        a.href=url.href;
      });
      all('[data-roe]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.roe===type)));
      const rate=current.price==null?'Уточнить цену':money(current.price);
      byId('rate').textContent=isCray?rate.replace(' BYN',' BYN')+'/кг':rate;
      byId('pieces').textContent=amountLabel();
      if(!keepText)input.value=num(weight);
      input.size=Math.max(1,input.value.length);
      input.style.width=Math.max(1.2,input.value.length*.72)+'em';
      input.setAttribute('aria-invalid','false');
      byId('quantity-error').textContent='';
      byId('weight').firstElementChild.disabled=weight<=step;
      byId('weight').lastElementChild.disabled=weight>=maxQuantity;
      const pending=spice&&wantSpice&&!quantityOf('p16');
      if(isCray){
        const sum=byId('weight-total'),value=total(current,weight);
        const text=value?value.replace(' BYN',' BYN')+' за '+num(weight)+' кг':'';
        if(text!==sum.textContent){
          if(sum.textContent&&text)window.fishCityUI.flash(sum);
          sum.textContent=text;
        }
        byId('cost').classList.toggle('with-spice',Boolean(pending));
      }
      const cost=pending?money((rangeCents(current,weight)[0]+rangeCents(productFor('p16'),1)[0])/100):total(current,weight);
      const actionCost=pending?cost+' со специями':cost;
      if(byId('cost').textContent!==actionCost)byId('cost').textContent=actionCost;
      clearTimeout(announceTimer);
      announceTimer=setTimeout(()=>{
        byId('quantity-status').textContent=[num(weight)+' '+unit,amountLabel(),actionCost].filter(Boolean).join(', ');
      },240);
      add.disabled=current.price==null||Boolean(types&&!type);
      const label=current.price==null?'Уточнить цену':add.disabled?'Выберите икру':saved===weight&&!pending?'В корзине':saved?'Обновить':'В корзину';
      if(byId('add-text').textContent!==label)byId('add-text').textContent=label;
      renderBundle();
    }
    function wireFoodPlan(){
      const panel=byId('food-plan');
      if(!panel)return;
      const open=byId('plan-open'),portionSelect=byId('per-guest'),apply=byId('apply-plan');
      const less=byId('guest-down'),more=byId('guest-up');
      const mass=g=>g>=1000?num(g/1000)+' кг':num(g)+' г';
      const stored=new URL(location.href).searchParams;
      let guests=Number(stored.get('diners'));
      if(!Number.isInteger(guests)||guests<1||guests>30)guests=2;
      let recommended=null;
      function refresh(){
        const target=Number(portionSelect.value)*guests;
        less.disabled=guests===1;more.disabled=guests===30;
        byId('guest-count').textContent=guests;
        byId('plan-weight').textContent='На '+guests+' '+plural(guests,['гостя','гостей','гостей'])+' нужно около '+mass(target);
        let note='',quantity='';
        recommended=null;
        if(current.fish||['zhivaya-ryba','ohlazhdennaya-ryba','zamorozhennaya-ryba'].includes(current.category)){
          const range=current.fish||current.format.match(/^(\d+)[–-](\d+)\s*г$/)?.slice(1).map(x=>Number(x)/1000);
          if(!range||range[0]===null){
            note='Вес одной рыбы уточним при заказе. Назовите менеджеру желаемый общий вес.';
          }else{
            const [min,max]=range;
            recommended=Math.ceil(target/Math.round(1000*(max||min)));
            const low=Math.round(recommended*min*1000);
            const high=max===null?null:Math.round(recommended*max*1000);
            quantity=recommended+' '+plural(recommended,['рыбу','рыбы','рыб']);
            note=(high===null?'Общий вес от '+mass(low):'Общий вес от '+mass(low)+' до '+mass(high))+'. ';
            if(max===null)note+='Считаем по минимальному весу. Уточним количество после взвешивания.';
            else if(target>low)note+=(recommended===1?'Попросите рыбу весом от ':'Попросите подобрать рыб общим весом от ')+mass(target)+'.';
            else if(target<low)note+='В этом размере останется запас.';
          }
        }else if(unit==='упак.'){
          const pack=current.format.match(/^(\d+(?:[.,]\d+)?)\s*(кг|г)$/);
          if(pack){
            const grams=Math.round(Number(pack[1].replace(',','.'))*(pack[2]==='кг'?1000:1));
            recommended=Math.ceil(target/grams);
            quantity=recommended+' '+plural(recommended,['упаковку','упаковки','упаковок']);
            note='В упаковке '+mass(grams)+'. Всего '+mass(recommended*grams)+'.';
          }
        }else if(unit==='кг'){
          recommended=Math.ceil(target/(1000*step))*step;
          quantity=num(recommended)+' кг';
          note='Шаг заказа '+num(step)+' кг.'+(recommended*1000>target?' Округлили вверх.':'');
        }
        byId('plan-desc').textContent=note;
        apply.hidden=!recommended;
        if(recommended)apply.textContent='Выбрать '+quantity+' · '+total(current,recommended);
      }
      function toggle(show){
        panel.hidden=!show;open.setAttribute('aria-expanded',String(show));
        if(show)refresh();
      }
      open.onclick=()=>toggle(panel.hidden);
      less.onclick=()=>{if(guests>1)guests--;refresh()};
      more.onclick=()=>{if(guests<30)guests++;refresh()};
      portionSelect.onchange=refresh;
      apply.onclick=()=>{
        if(!recommended)return;
        setQty(recommended);
        toggle(false);
        open.focus({preventScroll:true});
        if(byId('add').getBoundingClientRect().bottom>innerHeight)byId('weight').scrollIntoView({block:'center'});
      };
      panel.onkeydown=e=>{if(e.key==='Escape'){toggle(false);open.focus()}};
    }
    wireFoodPlan();
    function setQty(value,typing=false){
      weight=Math.max(step,Math.min(maxQuantity,value));
      if(!typing&&(isCray||params.has('qty')))updateURL();
      render(typing);
    }
    input.oninput=()=>{
      const v=readQuantity(input.value,unit);
      if(v!==null){setQty(v,true);return}
      input.setAttribute('aria-invalid','true');
      clearTimeout(announceTimer);
      byId('quantity-status').textContent='';
      if(isCray){
        byId('weight-total').textContent='';
        byId('serves').textContent='Укажите вес';
        byId('quantity-error').textContent='';
      }else showInvalid();
      byId('cost').textContent='';byId('pieces').textContent='';
      byId('bundle').hidden=true;
      add.disabled=true;
    };
    function showInvalid(){
      byId('quantity-error').textContent=unit==='кг'?'Введите от 0,5 до 999 кг с шагом 0,5 кг':'Введите целое число от 1 до 999.';
    }
    input.onblur=()=>{if(input.getAttribute('aria-invalid')==='true')showInvalid()};
    input.onchange=()=>{
      if(input.getAttribute('aria-invalid')==='true')return;
      // Replacing a tap target on blur can cancel the first tap in WebKit.
      input.value=num(weight);
      if(isCray||params.has('qty'))updateURL();
    };
    input.onfocus=()=>input.select();
    all('#weight button').forEach(b=>b.onclick=()=>setQty(weight+step*Number(b.dataset.by)));
    all('.size').forEach(b=>b.onclick=e=>{
      if(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
      e.preventDefault();
      if(!add.disabled)switchSize(productFor(b.dataset.id));
      else {input.focus();showInvalid()}
    });
    all('[data-roe]').forEach(b=>b.onclick=()=>{
      type=b.dataset.roe;lastSaved=quantityOf(key());weight=lastSaved||weight;
      updateURL();render();
    });
    if(spice)spice.onchange=()=>{
      wantSpice=spice.checked;
      if(input.getAttribute('aria-invalid')==='true')showSpice();
      else render();
    };
    add.onclick=()=>{
      if(add.disabled||!current.available)return;
      const pending=spice&&wantSpice&&!quantityOf('p16');
      if(quantityOf(key())!==weight)setOrderQuantity(key(),weight);
      if(pending)setOrderQuantity('p16',1);
      openOrder(add);
    };
    document.addEventListener('fishcity:orderchange',()=>{
      const q=quantityOf(key());
      if(q!==lastSaved){weight=q||weight;lastSaved=q;if(q&&orderDialog.open)updateURL()}
      if(spice&&quantityOf('p16'))wantSpice=false;
      render();
    });
    if('IntersectionObserver' in window)new IntersectionObserver(entries=>{
      buy.classList.toggle('pinned',entries[0].boundingClientRect.bottom<0);
    }).observe(buy);
    render(edited);
    if(edited)input.oninput();
    if(selectedRoe||edited&&input.getAttribute('aria-invalid')!=='true'&&(isCray||params.has('qty')))updateURL();
    if(!isCray)return;
    function stepDisplay(id,value,lo,hi,label){
      const group=byId(id);
      group.querySelector('strong').textContent=label;
      group.firstElementChild.disabled=value<=lo;
      group.lastElementChild.disabled=value>=hi;
    }
    function bindStep(id,change){
      byId(id).querySelectorAll('button').forEach(el=>el.onclick=()=>change(Number(el.dataset.by)));
    }
    function compare(){
      const table=byId('comparison'),head=node('div','cols');
      const kg=num(weight)+' кг';
      ['Один рак','В '+kg,'Цена за '+kg].forEach(t=>head.append(node('span','',t)));
      table.replaceChildren(head);
      sizes.forEach((p,i)=>{
        const row=button('','',()=>{pendingSize=p;comparison.close()});
        row.disabled=!p.available||p.price==null;
        row.setAttribute('aria-pressed',String(p===current));
        const label=node('strong','',names[i]);
        label.append(node('small','',sizeOf(p).weight));
        row.append(label,node('span','',amount(p,weight)),node('span','',total(p,weight)||'Нет цены'));
        table.append(row);
      });
    }
    let meal=calcPlan()?params.get('meal'):'side',guests=4;
    const planned=()=>guests*(meal==='main'?1:.5);
    function preview(){
      stepDisplay('visitors',guests,1,999,String(guests));
      all('[data-meal]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.meal===meal)));
      const w=planned();
      byId('estimate').textContent=num(w)+' кг · '+amount(current,w)+' · '+total(current,w);
      byId('apply').textContent='Выбрать '+num(w)+' кг';
    }
    bindStep('visitors',d=>{guests=Math.min(999,Math.max(1,guests+d));preview()});
    all('[data-meal]').forEach(el=>el.onclick=()=>{meal=el.dataset.meal;preview()});
    byId('apply').onclick=()=>{
      params.set('guests',guests);params.set('meal',meal);
      setQty(planned());byId('calc').close();byId('weight').scrollIntoView({block:'nearest'})};

    const comparison=byId('compare'),trigger=page.querySelector('[data-open="compare"]');
    let pendingSize=null,returning=false;
    function openComparison(){
      compare();
      comparison.showModal();
      comparison.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    }
    trigger.onclick=()=>{
      if(input.getAttribute('aria-invalid')==='true'){input.focus();showInvalid();return}
      history.pushState({...history.state,fcCompare:true},'');
      openComparison();
    };
    comparison.addEventListener('close',()=>{
      if(history.state?.fcCompare){returning=true;history.back()}
      trigger.focus({preventScroll:true});
    });
    window.addEventListener('popstate',()=>{
      if(history.state?.fcCompare){if(!comparison.open)openComparison();return}
      if(!comparison.open&&!returning)return;
      returning=false;
      if(comparison.open)comparison.close();
      if(pendingSize){const choice=pendingSize;pendingSize=null;switchSize(choice)}
      else updateURL();
    });
    all('[data-open="calc"]').forEach(b=>b.onclick=()=>{
      if(calcPlan())meal=params.get('meal');
      if(weight%1)meal='side';
      if(weight>499.5&&weight%1===0)meal='main';
      guests=Math.min(999,Math.round(weight*(meal==='side'?2:1)));preview();
      b.closest('dialog')?.close();
      byId('calc').showModal();
    });
  },{once:true});
})();
