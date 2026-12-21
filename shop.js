(() => {
  'use strict';

  const {features,flash,effect}=window.fishCityUI;
  const byId = id => document.getElementById(id);
  const siteRoot = new URL('.', document.currentScript.src);
  const catalog = byId('catalog-grid') ? byId('catalog') : null;
  const productPage = document.querySelector('.product-view');
  const search = byId('catalog-search');
  const sort = byId('catalog-sort');
  const status = byId('catalog-status');
  const grid = byId('catalog-grid');
  const more = byId('catalog-more');
  const reset = byId('catalog-reset');
  const orderDialog = byId('order-dialog');
  const orderContent = byId('order-content');
  const orderCount = byId('order-count');
  const hasOrder = Boolean(orderDialog && orderContent && orderCount);
  const orderLinks = Array.from(document.querySelectorAll('.order-open'));
  const pageSize = window.fishCityOrder?.size || 16;
  const firstProducts = window.fishCityOrder?.first || {};
  const {packGrams,per100,comparePacks,packChoice,maxQuantity, fishRange, countUnit, stepFor, readQuantity, rangeCents} = window.fishCityPricing;
  const orderKey = 'fish-city-shop-order-v1';
  const selectedWeight = readQuantity(new URL(location.href).searchParams.get('weight') || '', 'кг');
  const currency = new Intl.NumberFormat('ru-BY', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const decimal = new Intl.NumberFormat('ru-BY', { maximumFractionDigits: 3 });
  const alphabet = new Intl.Collator('ru', { sensitivity: 'base', numeric: true });
  const routes = { fish: 'ryba', shrimp: 'krevetki', seafood: 'moreprodukty', roe: 'ikra', gifts: 'podarochnye-nabory', crayfish: 'raki' };
  const sizesPage = Boolean(catalog?.dataset.catalogPreparation);
  const defaultGroup = catalog?.dataset.catalogGroup || '';
  const defaultPreparation = catalog?.dataset.catalogPreparation || '';
  const collections = {
    'krasnaya-ikra':'Красная икра', 'chernaya-ikra':'Чёрная икра', forel:'Форель',
    kraby:'Крабы', 'stejki-i-file':'Стейки и филе', 'zhivaya-ryba':'Живая рыба'
  };
  const collection = catalog?.dataset.collection || '';
  const members = new Set((catalog?.dataset.members || '').split(/\s+/));
  const inCollection = id => !collection || members.has(id);
  const zoneKey = 'fish-city-shop-zone';
  const zones = {
    minsk: { label: 'Минск в пределах МКАД', fee: 15, copy: 'В пределах МКАД — до 2 часов с оформления заказа. Точное время согласуем по телефону. Оплата при получении наличными или картой.' },
    belarus: { label: 'Другой город Беларуси', fee: 20, copy: 'Отправляем маршрутным транспортом после полной оплаты. Возможна отправка в день заказа или на выбранную дату. Рейс и стоимость согласуем заранее.' }
  };
  const pickupKey = 'fish-city-shop-pickup';
  function savedPickup() {
    try { return localStorage.getItem(pickupKey)==='1'; } catch { return false; }
  }
  let pickup = savedPickup();
  function setPickup(value) {
    pickup = value;
    try {
      if (value) localStorage.setItem(pickupKey,'1');
      else localStorage.removeItem(pickupKey);
    } catch {}
    document.dispatchEvent(new Event('fishcity:zonechange'));
  }
  let zone = savedZone();
  function savedZone() {
    try { return localStorage.getItem(zoneKey) === 'belarus' ? 'belarus' : 'minsk'; }
    catch { return 'minsk'; }
  }
  function chooseZone(id, persist = true) {
    // Browsing delivery tariffs outside the cart must not replace pickup.
    zone = id === 'belarus' ? id : 'minsk';
    if (persist) {
      try { localStorage.setItem(zoneKey, zone); } catch {}
    }
    const current = zones[zone];
    document.dispatchEvent(new Event('fishcity:zonechange'));
    if (byId('city')) {
      byId('city').value = zone;
      byId('delivery-price').textContent = 'от ' + current.fee + ' BYN';
      byId('delivery-copy').textContent = current.copy;
    }
    if (byId('order-zone') && !pickup) {
      byId('order-zone').value = zone;
      refreshShipping();
    }
  }
  chooseZone(zone, false);
  byId('city')?.addEventListener('change', event => chooseZone(event.target.value));
  document.querySelectorAll('[data-zone]').forEach(link => link.addEventListener('click', () => chooseZone(link.dataset.zone)));
  const sortOptions = ['default', 'name', 'price-asc', 'price-desc','unit-asc'];
  const filterKeys = ['group', 'category', 'preparation', 'q', 'sort', 'unavailable', 'kind', 'min', 'max', 'per', 'saved', 'dish', 'fishMax'];
  const phone = 'tel:+375299737895';

  let categories = new Map();
  let products = new Map();
  let groups = new Set();
  let order = new Map();
  let group = '';
  let preparation = '';
  let shown = pageSize;
  let matches = [];
  let orderOpener;

  function redirectLegacyCatalog() {
    const current = new URL(location.href);
    const catalogKeys = [...filterKeys, 'product'];
    const portions=byId('guest-form')&&['live','boiled'].includes(
      current.searchParams.get('kind')||current.searchParams.get('preparation'));
    if(!catalogKeys.some(key=>current.searchParams.has(key)&&
      !(portions&&['kind','preparation'].includes(key))))return false;
    const destination = new URL('catalog.html', siteRoot);
    destination.search = current.search;
    destination.hash = current.hash;
    location.replace(destination);
    return true;
  }

  function node(tag, className, content) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (content !== undefined) element.textContent = content;
    return element;
  }

  function button(className, title, onClick) {
    const element = node('button', className, title);
    element.type = 'button';
    element.addEventListener('click', onClick);
    return element;
  }

  function normalized(value) {
    return String(value || '').toLowerCase().replace(/ё/g, 'е')
      .replace(/[^a-zа-я0-9]+/gu, ' ').trim();
  }

  function groupPage(g, prep) {
    if (g === 'crayfish' && prep) return prep === 'boiled' ? 'varenye-raki' : 'zhivye-raki';
    return Object.hasOwn(routes, g) ? routes[g] : 'catalog';
  }
  function categoryUrl(g, prep) {
    const next = new URL(groupPage(g, prep) + '.html', siteRoot);
    if (selectedWeight && g === 'crayfish') next.searchParams.set('weight', selectedWeight);
    return next;
  }
  function canonicalSection(params) {
    if (!defaultGroup || collection) return false;
    // Calculations shared before the direct product links were introduced.
    const guests=Number(params.get('guests')), meal=params.get('meal');
    if (defaultPreparation==='boiled' && selectedWeight && Number.isInteger(guests) && guests<=999 &&
        ['side','main'].includes(meal) && selectedWeight===guests*(meal==='side' ? 0.5 : 1) &&
        [...params.keys()].every(key=>['weight','guests','meal'].includes(key))) {
      location.replace(productUrl('p7',{guests,meal,weight:selectedWeight}));
      return true;
    }
    const wanted = params.get('group') || defaultGroup;
    const prep = wanted === 'crayfish' ? params.get('preparation') || defaultPreparation : '';
    if (wanted === defaultGroup && prep === defaultPreparation) return false;
    const next = categoryUrl(wanted, ['boiled','live'].includes(prep) ? prep : '');
    if (next.pathname === location.pathname) return false;
    for (const key of [...filterKeys.filter(k=>!['group','preparation'].includes(k)),'product']) {
      if (params.has(key)) next.searchParams.set(key, params.get(key));
    }
    next.hash = location.hash;
    location.replace(next);
    return true;
  }

  function fishSize(product) {
    const [min,max]=product.fish;
    if(min===null)return '';
    const grams=max!==null && max<1;
    const unit=grams?' г':' кг', value=n=>decimal.format(grams?n*1000:n);
    return (max===null?'от '+value(min):value(min)+'–'+value(max))+unit;
  }
  function invalidQuantity(unit) { return unit === 'кг' ? 'Введите от 0,5 до 999 кг с шагом 0,5 кг.' : 'Введите целое число от 1 до 999.'; }
  function sizeOf(product) {
    const match = product.title.match(/(\d+)(?:-(\d+)|\+)/);
    const count = product.details.match(/~(\d+)/);
    return { weight: match ? match[1] + (match[2] ? '–' + match[2] : '+') + ' г' : product.title,
      count: count ? '≈ ' + count[1] + ' шт./кг' : '', name: product.title.split(' ')[1] };
  }
  function portion(product, qty) {
    if (product.fish && qty) {
      const [min,max] = product.fish;
      if (min === null) return 'Вес уточним';
      const format = kg => decimal.format(kg * qty);
      return (max === null ? 'от ' + format(min) : '≈ ' + format(min) + '–' + format(max)) + ' кг';
    }
    if (!isWeighedCrayfish(product) || !qty) return '';
    const rate = Number(product.details.match(/~(\d+)/)?.[1]);
    if (!rate) return '';
    const count = rate * qty;
    return '≈ ' + (Number.isInteger(count) ? count : Math.floor(count) + '–' + Math.ceil(count)) + ' шт.';
  }
  const roeLabels = {keta:'Кета', pink:'Горбуша', sockeye:'Нерка'};
  const roeOptions = new Map([['p144',['keta','pink']],['p154',['keta','pink']],['p155',['keta','pink','sockeye']]]);
  const boxTitles = new Map([
    ['p144', 'Бокс с 20 раками S и красной икрой'],
    ['p154', 'Подарочный набор с двумя банками икры и ложкой'],
    ['p155', 'Бокс с 15 раками S и красной икрой'],
    ['p158', 'Коробка с 15 раками S'],
    ['p159', 'Коробка с 20 раками S']
  ]);
  function variantKey(id, type) { return type ? id + '~' + type : id; }
  function skuFor(key) {
    const [id, type] = key.split('~');
    if (key !== id && (!roeOptions.get(id)?.includes(type) || variantKey(id, type) !== key)) return null;
    return productFor(id);
  }
  function variantOf(key) { return key.split('~')[1] || ''; }
  function variantLabel(key) {
    const type = variantOf(key);
    return type ? 'Икра · ' + roeLabels[type] : '';
  }
  function productName(product) {
    if (product.fish || product.title.endsWith(product.format)) return product.title;
    return [product.title, product.format].filter(Boolean).join(' — ');
  }

  function productUrl(id, context) {
    const url = new URL('products/' + id + '.html', siteRoot);
    if (context) url.search = new URLSearchParams(Object.entries(context).filter(([, value]) => value));
    const p=productFor(id);
    const kg=context?.q ? calculatedQuantity(p) : isWeighedCrayfish(p) && selectedWeight;
    if (kg) url.searchParams.set(isWeighedCrayfish(p)?'weight':'qty',kg);
    return url.href;
  }

  function productLink(className, product, text, context) {
    const link = node('a', className, text);
    link.href = productUrl(product.id, context);
    return link;
  }

  function priceLabel(product) {
    if (product.price === null) return product.available ? 'Уточнить цену' : 'Цена по запросу';
    return currency.format(product.price) + ' BYN' + (product.unit ? ' / ' + product.unit : '');
  }

  function priceNode(product, className) {
    const label = node('p', className);
    if (product.price === null) {
      label.textContent = priceLabel(product);
    } else {
      label.append(node('strong', '', currency.format(product.price) + ' BYN'));
      if (product.unit) label.append(node('span', '', product.category==='ikra' ? ' за банку' : ' / ' + product.unit));
    }
    return label;
  }

  function imageFor(product, className, lazy) {
    if (!product.image) return node('span', 'product-placeholder', 'Фото отсутствует');
    const image = node('img', className);
    const cover = isWeighedCrayfish(product) ? 'assets/photos/'+(product.preparation==='boiled'?'dish':'live')+'.webp' : product.image;
    if (lazy) image.loading = 'lazy';
    const small = cover.replace('assets/photos/', 'assets/small/photos/');
    if (className === 'product-image' && small !== cover) {
      image.sizes = '(max-width: 760px) 46vw, (max-width: 1150px) 30vw, 295px';
      image.srcset = new URL(small,siteRoot).href + ' 360w, ' + new URL(cover,siteRoot).href + ' 640w';
    }
    image.src = new URL(small, siteRoot).href;
    image.alt = '';
    image.decoding = 'async';
    if (product.imageWidth) image.width = product.imageWidth;
    if (product.imageHeight) image.height = product.imageHeight;
    return image;
  }

  function isWeighedCrayfish(product) {
    return product?.unit === 'кг' && categories.get(product.category)?.group === 'crayfish';
  }

  function calculatedQuantity(product) {
    if (searchWeight && product?.unit==='кг' && !product.fish) return searchWeight;
    return isWeighedCrayfish(product) ? selectedWeight : null;
  }


  function applyWeightSelection() {
    if (!selectedWeight) return;
    const page = location.pathname.split('/').pop().replace(/\.html$/, '');
    const crayfishPage = ['raki', 'varenye-raki', 'zhivye-raki'].includes(page);
    if (!crayfishPage && !catalog) return;
    for (const link of document.querySelectorAll('a[href]')) {
      const url = new URL(link.href);
      if (url.origin !== siteRoot.origin) continue;
      const name = url.pathname.split('/').pop().replace(/\.html$/, '');
      const product = url.pathname.includes('/products/') && productFor(name);
      if (['raki', 'varenye-raki', 'zhivye-raki', 'catalog'].includes(name) || isWeighedCrayfish(product)) {
        url.searchParams.set('weight', selectedWeight);
        link.href = url.href;
      }
    }
    const note = node('aside', 'wrap calculated-weight');
    note.setAttribute('aria-label', 'Вес из калькулятора');
    const selection = new URL(location.href).searchParams;
    const guests = Number(selection.get('guests')), side = selection.get('meal') === 'side';
    const fromCalculator = ['side','main'].includes(selection.get('meal')) && Number.isInteger(guests) && guests >= 1 && guests <= 999 && selectedWeight === guests * (side ? 0.5 : 1);
    if (fromCalculator) {
      const countLabel = new Intl.PluralRules('ru').select(guests);
      const ending = countLabel === 'one' ? 'гостя' : 'гостей';
      const edit = node('a','','Изменить');
      edit.href = new URL('index.html?guests=' + guests + '#calculator',siteRoot).href;
      const summary = node('p','', 'На ' + guests + ' ' + ending + ' · ' + decimal.format(selectedWeight) + ' кг');
      summary.append(node('small','',side ? 'К другим блюдам' : 'Основное блюдо'));
      note.append(summary, edit);
    } else note.append(node('p', '', 'Вес раков · ' + decimal.format(selectedWeight) + ' кг'));
    const clear = node('a', '', 'Сбросить вес');
    const cleanUrl = new URL(location.href);
    for (const key of ['weight','guests','meal']) cleanUrl.searchParams.delete(key);
    clear.href = cleanUrl.href;
    clear.dataset.weightReset = '';
    note.append(clear);
    const anchor = catalog?.querySelector('.catalog-heading') || document.querySelector('.landing-breadcrumbs');
    anchor?.after(note);
  }

  function productOrderControls(product) {
    const controls = node('div', 'product-order');
    if (roeOptions.has(product.id)) {
      controls.append(productLink('product-add choose-roe',product,'Выбрать икру',cardContext()));
      return controls;
    }
    controls.dataset.cardOrderProduct = product.id;
    const weighed=countUnit(product)==='кг';
    const cray = isWeighedCrayfish(product);
    const add = cray ? productLink('product-add',product,'',cardContext()) : button('product-add', '', () => {
      if(weighed)weightDialog(product,add);
      else if(!order.has(product.id))setOrderQuantity(product.id,1);
    });
    if(weighed){
      add.classList.add('choose-weight');add.textContent='Выбрать вес';
      if(!cray)add.setAttribute('aria-haspopup','dialog');
    }else{
      add.append(symbol('basket'),node('span','','В корзину'));
    }
    const stepper = node('div', 'product-stepper');
    stepper.setAttribute('role', 'group');
    stepper.setAttribute('aria-label', 'Количество в корзине: ' + productName(product));
    const value = node('span', 'product-stepper-value');
    value.setAttribute('aria-live', 'polite');
    value.setAttribute('aria-atomic', 'true');
    const decrease = button('product-stepper-button', '−', () => stepOrderQuantity(product.id, -1));
    decrease.setAttribute('aria-label', 'Уменьшить количество: ' + productName(product));
    const increase = button('product-stepper-button', '+', () => stepOrderQuantity(product.id, 1));
    increase.setAttribute('aria-label', 'Увеличить количество: ' + productName(product));
    stepper.append(decrease, value, increase);
    controls.append(add, stepper);
    controls.append(node('span','order-subtotal'));
    updateCardOrder(controls);
    return controls;
  }

  function updateCardOrder(controls) {
    const product = productFor(controls.dataset.cardOrderProduct);
    const quantity = order.get(product.id) || 0;
    const add = controls.querySelector('.product-add');
    const stepper = controls.querySelector('.product-stepper');
    const value = stepper.querySelector('.product-stepper-value');
    const [decrease, increase] = stepper.querySelectorAll('.product-stepper-button');
    const active = document.activeElement;
    const formatted = decimal.format(quantity) + ' ' + countUnit(product);
    decrease.setAttribute('aria-label', quantity === stepFor(product) ? 'Убрать из корзины ' + productName(product) : 'Уменьшить количество ' + productName(product));
    const target = quantity || calculatedQuantity(product) || 1;
    const kg=countUnit(product)==='кг';
    const qty=quantity||calculatedQuantity(product);
    const subtotal=controls.querySelector('.order-subtotal');
    subtotal.hidden=!qty;
    if(product.fish){
      subtotal.hidden=qty<=1 || product.fish[0]===null;
      subtotal.textContent=subtotal.hidden?'':'Всего '+portion(product,qty)+' · '+lineAmount(product,qty);
    }else if(qty)subtotal.textContent=[portion(product,qty),lineAmount(product,qty)].filter(Boolean).join(' · ');
    if(kg&&calculatedQuantity(product))add.textContent='Выбрать '+decimal.format(target)+' кг';
    add.title=(kg?'Выбрать вес':'В корзину · 1 '+countUnit(product))+' · '+productName(product);
    add.setAttribute('aria-label',add.title);
    const justAdded=controls.isConnected&&!add.hidden&&quantity>0;
    add.hidden = quantity > 0;
    stepper.hidden = quantity === 0;
    increase.disabled = quantity >= maxQuantity;
    if (value.textContent !== formatted) value.textContent = formatted;
    if(justAdded)flash(value,120);
    if(quantity)stepper.setAttribute('aria-label',[productName(product),formatted,subtotal.textContent].join(' · '));
    if (justAdded || active === add && add.hidden) focusOpener(increase.disabled ? decrease : increase);
    if (stepper.hidden && stepper.contains(active)) focusOpener(add);
    if (active === increase && increase.disabled) focusOpener(decrease);
  }

  function stepOrderQuantity(id, step) {
    const quantity = (order.get(id) || 0) + step * stepFor(productFor(id));
    setOrderQuantity(id, Math.max(0, Math.min(maxQuantity, quantity)));
  }

  const listing = p => window.fishCityCards[p.id];
  const savedKey = id => 'fish-city-shop-loved-'+id;
  const favorites = new Set();
  let cards = [], quick = '', budgetLow = '', budgetHigh = '', measure = '', onlySaved = false;
  const selections = new Map();
  function symbol(key) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('class','icon');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const use=document.createElementNS(svg.namespaceURI,'use');
    use.setAttribute('href','#ic-'+key);
    svg.append(use);
    return svg;
  }
  const quickSets = window.fishCityTabs;
  const specific = {
    spices:p=>p.id==='p16',pink:p=>/горбуш/i.test(p.title),keta:p=>/кеты/i.test(p.title),sockeye:p=>/нерки/i.test(p.title),
    black:p=>/ч[её]рная/i.test(p.title),clean:p=>/очищ/i.test(p.title+p.details),shell:p=>/в панцире/i.test(p.title+p.details),
    cooked:p=>/вар[её]но-морож/i.test(p.title),breaded:p=>/панировк/i.test(p.title),
    raki:p=>/рак(?:ами|ов)/i.test(p.title),crab:p=>/краб/i.test(p.title),caviar:p=>/икр/i.test(p.title)
  };
  // Scope search and rendering together. The cart still needs the full products map.
  let catalogItems = [], findProducts;
  let searchWeight=null;
  // null means browsing. An explicitly submitted blank search is the empty string.
  let submittedQuery=null;
  function dismissBlankSearch(){
    if(submittedQuery==='')submittedQuery=null;
  }
  let categoryId='', showUnavailable=false;
  // Apply meal choices before grouping so that only matching sizes are selectable.
  const meals={
    two:['Для ужина на двоих',[24,25,27,35,36,40,42,44,45,46,49,50,51,52,53,54,55,56,57,58,59,61,62,63,118,119,120,123,124,125]],
    grill:['Для гриля',[18,19,20,21,22,23,24,25,26,29,30,31,32,33,34,35,36,37,38,39,42,43,44,45,46,47,49,51,52,53,54,60,61,62,63,116,117,118,120,122]],
    bake:['Для запекания',[18,19,20,21,22,23,24,25,26,27,29,30,31,32,33,34,35,36,37,38,39,40,42,43,44,45,46,47,49,50,51,52,55,56,57,58,59,62,63]],
    soup:['Для ухи',[18,19,20,21,22,23,24,25,26,27,29,30,31,32,33,34,35,36,37,38,39,40,43,46,47,57,62,63]],
    pan:['Для жарки',[24,25,27,35,36,40,42,44,45,46,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,114,116,117,118,119,120,121,122]],
    plate:['Для нарезки',[64,66,67,68,69,70,71,72]],
    salad:['Для салата',[119,121,122,124,125]],
    snack:['Для закуски',[113,114,115,123,124,125]]
  };
  const menus={fish:['two','grill','bake','soup','pan','plate'],shrimp:['two','grill','pan','salad','snack']};
  let mealFilter='', fishLimit='';
  function wholePrice(p){
    if(!p.available)return null;
    if(p.fish)return rangeCents(p,1)?.[1]??null;
    if(p.unit==='шт.'&&['zhivaya-ryba','ohlazhdennaya-ryba','zamorozhennaya-ryba'].includes(p.category))return Math.round(p.price*100);
    return null;
  }
  function matchesMeal(p){
    if(mealFilter&&!meals[mealFilter][1].includes(Number(p.id.slice(1))))return false;
    if(!fishLimit)return true;
    const cost=wholePrice(p);
    return cost!==null&&cost<=Number(fishLimit)*100;
  }
  const allowsBudget=()=>group==='fish'&&(!collection||catalogItems.some(p=>wholePrice(p)!==null))&&!['stejki-i-file','holodnoe-kopchenie'].includes(categoryId);
  function availableMeals(){
    return (menus[group]||[]).filter(key=>meals[key][1].some(n=>{
      const p=productFor('p'+n);
      return p?.available && inCollection(p.id) && categories.get(p.category).group===group &&
        (!categoryId||categoryId===p.category) && (!quick||specific[quick](p));
    }));
  }
  function showMenu(){
    const panel=byId('menu-filter'), types=availableMeals();
    panel.hidden=!types.length;
    if(panel.hidden)return;
    const dishes=byId('meal-choice'), limit=byId('fish-limit');
    dishes.labels[0].querySelector('span').textContent=group==='shrimp'?'Для чего выбираете креветки?':'Для чего выбираете рыбу?';
    if(dishes.dataset.menu!==types.join(',')){
      dishes.dataset.menu=types.join(',');
      dishes.replaceChildren(new Option('Для любого блюда',''),...types.map(id=>new Option(meals[id][0],id)));
    }
    byId('fish-limit-wrap').hidden=!allowsBudget();
    limit.value=fishLimit;dishes.value=mealFilter;
    byId('fish-limit-note').hidden=!fishLimit;
    dishes.classList.toggle('applied',Boolean(mealFilter));
    limit.classList.toggle('applied',Boolean(fishLimit));
  }
  function wireMenu(){
    byId('meal-choice').onchange=e=>{
      mealFilter=e.target.value;
      if(mealFilter==='plate')fishLimit='';
      dismissBlankSearch();updateFilters();
    };
    byId('fish-limit').onchange=e=>{
      fishLimit=e.target.value;
      if(fishLimit&&mealFilter==='plate')mealFilter='';
      selections.clear();dismissBlankSearch();updateFilters();
    };
  }
  function chooseType(id) {
    if(group!=='fish'||['stejki-i-file','holodnoe-kopchenie'].includes(id))fishLimit='';
    categoryId=quick=preparation='';
    if(group==='fish'||group==='seafood') categoryId=id;
    else if(group==='crayfish'&&['boiled','live'].includes(id)) preparation=id;
    else quick=id;
    if(!availableMeals().includes(mealFilter))mealFilter='';
  }
  function quickButtons(){
    const bar=byId('quick-options');
    bar.replaceChildren();
    for(const [id,label] of quickSets[defaultGroup]){
      if(defaultGroup==='crayfish'){
        const link=node('a','market-tab',label);
        const next=categoryUrl('crayfish',id==='spices'?'':id);
        if(id==='spices')next.searchParams.set('kind',id);
        if(selectedWeight)for(const key of ['guests','meal']){
          const v=new URL(location.href).searchParams.get(key);
          if(v)next.searchParams.set(key,v);
        }
        link.href=next.href;
        link.dataset.tab=id;
        bar.append(link);
      }else{
        const b=button('market-tab',label,()=>{
          if(!defaultGroup){if(group!==id)mealFilter=fishLimit='';group=id;chooseType('');buildTypes()}
          else chooseType(id);
          dismissBlankSearch();
          updateFilters();
        });
        b.dataset.tab=id;bar.append(b);
      }
    }
    buildTypes();
  }
  function buildTypes(){
    const types=byId('quick-types');
    types.replaceChildren();
    types.hidden=Boolean(defaultGroup||!group);
    if(types.hidden)return;
    for(const [id,label] of quickSets[group]){
      const tab=button('type-option',label,()=>{
        chooseType(id);dismissBlankSearch();updateFilters();
      });
      tab.dataset.tab=id;
      types.append(tab);
    }
  }
  function highlightTabs(list,id){
    for(const tab of list.children){
      const active=tab.dataset.tab===id;
      if(tab.tagName==='A'){
        if(active)tab.setAttribute('aria-current','page');
        else tab.removeAttribute('aria-current');
      }else tab.setAttribute('aria-pressed',String(active));
      if(active&&list.clientWidth){
        if(!id)list.scrollLeft=0;
        else if(tab.offsetLeft<list.scrollLeft||tab.offsetLeft+tab.offsetWidth>list.scrollLeft+list.clientWidth)
          list.scrollLeft=tab.offsetLeft-8;
      }
    }
  }
  function inScope(p){
    return (!group||categories.get(p.category).group===group) &&
      (!preparation||p.preparation===preparation) &&
      (!quick||specific[quick](p)) && (!onlySaved||favorites.has(p.id)) &&
      (!categoryId||p.category===categoryId) &&
      (!measure||p.unit===measure) &&
      (!budgetLow||p.price!==null&&p.price>=Number(budgetLow)) &&
      (!budgetHigh||p.price!==null&&p.price<=Number(budgetHigh));
  }
  function searchAdvice(query,items,elsewhere){
    const panel=byId('search-advice');
    panel.replaceChildren();panel.hidden=true;
    const groups=groupItems(items.filter(p=>p.available)).sort((a,b)=>query.scores.get(b[0].id)-query.scores.get(a[0].id));
    if(!groups.length || !(elsewhere||query.guests))return;
    panel.hidden=false;
    if(elsewhere){
      const next=categoryUrl('','');
      next.searchParams.set('q',submittedQuery);next.hash='catalog';
      const link=node('a','advice-more','Все результаты в каталоге');
      link.href=next.href;
      panel.append(link);
    }
    const plan=query.guests&&!query.weight;
    if(plan) panel.append(node('h2','', 'Порции · '+plural(query.guests,['гость','гостя','гостей']).replace(' ',' ')));
    else if(!elsewhere) {panel.hidden=true;return;}
    const list=node('div','advice-list');
    for(const family of groups.slice(0,plan?2:3)){
      const p=family.reduce((best,v)=>v.price<best.price?v:best), row=node('div','advice-item');
      const context=elsewhere?{q:submittedQuery}:cardContext();
      const title=productLink('advice-name',p,listing(p).name,context);
      const lowest=Math.min(...family.map(v=>v.price));
      const label=family.length>1&&family.some(v=>v.price!==lowest)?'от ':'';
      const rate=label+decimal.format(lowest)+' BYN / '+p.unit;
      const main=node('div','advice-product');
      main.append(title,node('small','',rate));row.append(main);
      if(plan){
        for(const [meal,caption,factor] of [['side','К другим блюдам',.5],['main','Основное блюдо',1]]){
          const kg=query.guests*factor;
          const a=productLink('advice-pick',p,caption,context);
          const url=new URL(a.href);
          url.searchParams.set('weight',kg);url.searchParams.set('guests',query.guests);url.searchParams.set('meal',meal);
          a.href=url.href;a.append(node('b','',decimal.format(kg)+' кг'));row.append(a);
        }
      }
      list.append(row);
    }
    panel.append(list);
  }
  // Keep the list in JSON-LD consistent with the visible cards after filters or pagination.
  function syncListing(){
    const schema = byId('fc-schema');
    if(!schema || !grid)return;
    const graph = JSON.parse(schema.textContent);
    const list = graph['@graph'].find(entry=>entry['@type']==='ItemList');
    if(!list)return;
    const base = graph['@graph'].find(entry=>entry['@type']==='WebSite').url;
    list.itemListElement = Array.from(grid.querySelectorAll('.product-card[data-product-id]'),(card,i)=>{
      const item=productFor(card.dataset.productId);
      return {'@type':'ListItem',position:i+1,url:base+'products/'+item.id+'.html',name:listing(item).name};
    });
    list.numberOfItems=list.itemListElement.length;
    schema.textContent=JSON.stringify(graph);
  }
  function groupItems(items){
    const rows=new Map();
    for(const p of items){
      const key=listing(p).family;
      if(!rows.has(key))rows.set(key,[]);
      rows.get(key).push(p);
    }
    return Array.from(rows.values());
  }
  function plural(n,words=['товар','товара','товаров']){
    return n+' '+words[({one:0,few:1,many:2})[new Intl.PluralRules('ru').select(n)]??2];
  }
  function activeFilters(){
    showMenu();
    const selected=preparation||quick||categoryId;
    if(!collection)highlightTabs(byId('quick-options'),defaultGroup?selected:group);
    highlightTabs(byId('quick-types'),selected);
    const tags=byId('filter-tags');
    tags.replaceChildren();
    function chip(label,remove){
      const b=button('market-chip',label,()=>{remove();updateFilters()});
      b.setAttribute('aria-label','Снять фильтр · '+label);b.append(symbol('close'));tags.append(b);
    }
    // Old bookmarks can include restrictions no longer offered in the toolbar.
    if(categoryId&&(collection||!quickSets[group]?.some(([k])=>k===categoryId)))
      chip(categories.get(categoryId).title,()=>categoryId='');
    if(collection&&quick)chip(quickSets[group].find(([k])=>k===quick)[1],()=>quick='');
    if(mealFilter)chip(meals[mealFilter][0],()=>mealFilter='');
    if(fishLimit)chip('До '+fishLimit+' BYN за рыбу',()=>fishLimit='');
    if(measure)chip('За '+measure,()=>measure='');
    if(budgetLow||budgetHigh)chip([budgetLow&&'от '+budgetLow.replace('.',','),budgetHigh&&'до '+budgetHigh.replace('.',','),'BYN'].filter(Boolean).join(' '),()=>{budgetLow=budgetHigh=''});
    if(showUnavailable)chip('Включая недоступные',()=>showUnavailable=false);
    if(sort.value!=='default')chip(sort.selectedOptions[0].text,()=>{sort.value='default';selections.clear()});
    if(onlySaved)chip('Избранное',()=>onlySaved=false);
    byId('only-saved').setAttribute('aria-pressed',String(onlySaved));
    sort.parentElement.classList.toggle('sorted',sort.value!=='default');
    reset.hidden=!(group!==defaultGroup||preparation!==defaultPreparation||categoryId||submittedQuery!==null||quick||tags.childElementCount);
  }
  function wireFacets(){
    if(!collection)quickButtons();
    byId('only-saved').onclick=()=>{onlySaved=!onlySaved;dismissBlankSearch();updateFilters()};
    const modal=byId('market-weight');
    modal.querySelector('.dismiss').onclick=()=>modal.close();
    modal.addEventListener('click',e=>{
      if(e.target!==modal)return;
      const r=modal.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();
    });
  }
  function weightDialog(p,opener){
    const modal=byId('market-weight'),input=byId('kg'),buy=byId('weight-buy');
    const minus=byId('kg-less'),plus=byId('kg-more');
    const text=node('div','');
    text.append(node('b','',listing(p).name),node('p','',[listing(p).variant,priceLabel(p)].filter(Boolean).join(' · ')));
    byId('weight-product').replaceChildren(imageFor(p,''),text);
    const get=()=>readQuantity(input.value,'кг');
    function renderWeight(n){
      if(n!==undefined)input.value=decimal.format(n);
      const q=get();
      minus.disabled=!q||q<=.5;plus.disabled=!q||q>=maxQuantity;buy.disabled=!q;
      byId('weight-info').textContent=q?portion(p,q)||'Шаг 0,5 кг':'Введите от 0,5 до 999 кг с шагом 0,5 кг.';
      buy.textContent=q?'В корзину · '+lineAmount(p,q):'Проверьте вес';
    }
    input.oninput=()=>renderWeight();input.onfocus=()=>input.select();
    input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();buy.click()}};
    minus.onclick=()=>renderWeight(get()-.5);plus.onclick=()=>renderWeight(get()+.5);
    buy.onclick=()=>{
      const q=get();if(!q)return;
      modal.close();setOrderQuantity(p.id,q);
      opener.closest('.product-order')?.querySelector('.product-stepper-button:last-child')?.focus({preventScroll:true});
    };
    renderWeight(calculatedQuantity(p)||.5);
    modal.showModal();
  }
  function choiceLabel(p){
    const info=listing(p);
    if(isWeighedCrayfish(p))return sizeOf(p).weight;
    return info.variant||p.format.replace('.',',').replace(/(\d)-(\d)/,'$1–$2');
  }
  function syncPackSort(){
    const known=cards.filter(row=>row.some(packGrams));
    const comparable=features.comparePacks&&known.length>=2&&new Set(known.flat().filter(packGrams).map(p=>p.category)).size===1&&
      matches.every(p=>p.category===known[0].find(packGrams).category);
    const opt=sort.querySelector('option[value="unit-asc"]');
    if(opt){
      if(!comparable&&sort.value==='unit-asc'){sort.value='default';writeFilters()}
      opt.hidden=opt.disabled=!comparable;
    }
    const cheap=sort.querySelector('[value="price-asc"]');
    cheap.textContent=comparable&&matches.every(packGrams)?'Дешевле за упаковку':'Сначала дешевле';
  }
  function comparePack(p){
    if(['ikra','krevetki'].includes(p.category)){
      const grams=packGrams(p);
      return grams&&(sort.value==='unit-asc'||grams!==100||p.category==='ikra')?
        currency.format(per100(p))+' BYN за 100 г':'';
    }
    const m=(p.format||p.title).match(/(\d+(?:[.,]\d+)?)\s*(кг|г)(?![а-я])/i);
    if(!m||!p.available||!(p.category==='ikra'||p.unit==='упак.'))return '';
    const grams=Number(m[1].replace(',','.'))*(m[2]==='кг'?1000:1);
    return grams&&(p.category==='ikra'||grams!==100) ? currency.format(p.price*100/grams)+' BYN за 100 г' : '';
  }
  function describe(p,many){
    const info=listing(p);
    const code=p.id;
    if(!p.available)return '';
    if(isWeighedCrayfish(p))return sizeOf(p).count.replace('шт./кг','шт. в 1 кг');
    if(p.fish)return '';
    if(sort.value==='unit-asc'&&packGrams(p))return comparePack(p);
    if(p.category==='ikra')return comparePack(p)||'Цена за банку';
    if(p.category==='podarochnye-nabory')return info.hint;
    if(code==='p16')return 'Для домашней варки';
    if(info.hint)return info.hint;
    if(code==='p137')return 'Один осьминог · 1–2 кг';
    if(p.unit==='упак.')return comparePack(p);
    if(p.category==='kraby')return p.id==='p111'?'Варёно-мороженое':p.id==='p110'?'Варёно-мороженый':'Варёно-мороженые';
    if(p.category==='holodnoe-kopchenie')return p.details.match(/Страна: ([^;]+)/)?.[1]||'На вес';
    if(p.category==='stejki-i-file')return p.details.match(/Страна: ([^;]+)/)?.[1]||'На вес';
    return many?'':p.details.match(/Страна: ([^;]+)/)?.[1]||'';
  }
  function markSaved(b,p){
    const yes=favorites.has(p.id);
    b.setAttribute('aria-pressed',String(yes));
    b.setAttribute('aria-label',(yes?'Убрать из избранного · ':'В избранное · ')+p.title);
    b.title=yes?'Убрать из избранного':'В избранное';
  }
  function saveButton(p){
    const b=button('market-save','',()=>{
      const yes=!favorites.has(p.id);
      if(yes)favorites.add(p.id);else favorites.delete(p.id);
      try {if(yes)localStorage.setItem(savedKey(p.id),'yes');else localStorage.removeItem(savedKey(p.id))}catch{}
      markSaved(b,p);
      if(onlySaved)updateFilters();
    });
    b.append(symbol('heart'));markSaved(b,p);return b;
  }
  function readFavorites(){
    favorites.clear();
    try {for(const key of products.keys())if(localStorage.getItem(savedKey(key))==='yes')favorites.add(key)}catch{}
  }
  function cardContext(){
    const params=currentFilters();
    if(defaultGroup)params.section=collection||groupPage(defaultGroup,defaultPreparation);
    return params;
  }
  function priceAndAction(p){
    const row=node('div','market-buy');
    if(p.available){
      const price=priceNode(p,'rate');
      row.append(price,productOrderControls(p));
    }else row.append(node('p','market-unavailable','Временно нет'),productLink('market-alternative',p,'Похожие',cardContext()));
    return row;
  }
  function pickVariant(productsInCard){
    const remembered=selections.get(listing(productsInCard[0]).family);
    if(sort.value==='unit-asc')return packChoice(productsInCard,remembered);
    if(!remembered&&sort.value.startsWith('price-'))return productsInCard.reduce((a,b)=>comparePrice(a,b,sort.value==='price-desc')<=0?a:b);
    return productsInCard.find(p=>p.id===remembered)||productsInCard.find(p=>order.has(p.id))||productsInCard[0];
  }
  function variantControl(variants,current,change){
    const wrap=node('label','market-variant');
    const selector=node('select','');
    const label=isWeighedCrayfish(current)?'Вес одного рака':current.fish?'Вес одной рыбы':current.category==='ikra'?'Вес банки':'Вариант';
    selector.setAttribute('aria-label',label+' · '+listing(current).name);
    for(const p of variants){
      const option=new Option(choiceLabel(p)+' — '+priceLabel(p),p.id);
      option.selected=p===current;
      selector.append(option);
    }
    selector.onchange=()=>change(productFor(selector.value));
    wrap.append(node('span','',choiceLabel(current)),symbol('down'),selector);
    return wrap;
  }
  function fishSpec(p,variants,change,expanded){
    const spec=node('div','fish-spec');
    if(p.fish[0]===null){
      spec.append(node('p','market-meta','Вес одной рыбы и сумму уточним после взвешивания.'));
      return spec;
    }
    const line=node('div','market-spec');
    line.append(node('span','fish-size-label','Вес одной рыбы'));
    line.append(variants.length>1?variantControl(variants,p,change):node('b','market-size',choiceLabel(p)));
    const details=node('details','fish-estimate');
    const summary=node('summary','');
    const estimate=fishEstimate(p,1);
    const copy=node('span','fish-per-piece');
    copy.append('За одну рыбу ',node('span','',estimate));
    summary.append(copy);
    const help=node('span','fish-help','?');
    help.setAttribute('aria-hidden','true');
    summary.setAttribute('aria-label','За одну рыбу '+estimate+'. Как считается цена');
    summary.append(help);
    const [min,max]=p.fish;
    const kg=max===null?min:(min+max)/2;
    const amount=Math.round(Math.round(p.price*100)*kg)/100;
    const example='Например, при весе '+decimal.format(kg)+'\u00a0кг рыба стоит '+currency.format(amount)+'\u00a0BYN.';
    const text=[listing(p).hint,example,'Точную сумму согласуем после взвешивания.'];
    details.append(summary,node('p','market-meta',text.filter(Boolean).join(' ')));
    details.open=expanded;
    spec.append(line,details);
    return spec;
  }
  function productCard(variants, position){
    const card=node('article','product-card');
    const filters=cardContext();
    const cray=defaultGroup==='crayfish'&&isWeighedCrayfish(variants[0]);
    const choices=variants.length>1;
    if(cray)card.classList.add('cray-choice');
    if(defaultGroup==='crayfish'&&variants[0].id==='p16')card.classList.add('spice-line');
    function change(p){
      const top=card.getBoundingClientRect().top;
      selections.set(listing(p).family,p.id);
      draw(p);
      if(['unit-asc','price-asc','price-desc'].includes(sort.value)){
        sortFamilies();
        const rank=cards.indexOf(variants);
        const current=Array.from(grid.children).filter(el=>el.classList.contains('product-card'));
        if(rank>=current.length){
          for(let i=current.length-1;i<rank;i++)grid.append(productCard(cards[i],i));
          shown=Math.max(shown,rank+1);
          more.hidden=shown>=cards.length;
          more.textContent='Показать ещё '+Math.min(pageSize,Math.max(0,cards.length-shown));
        }
        const siblings=Array.from(grid.querySelectorAll('.product-card')).filter(el=>el!==card);
        if(siblings[rank]!==card.nextElementSibling)grid.insertBefore(card,siblings[rank]||null);
        window.scrollBy({top:card.getBoundingClientRect().top-top,behavior:'instant'});
      }
      syncListing();
      updatePortions();
      (card.querySelector('[aria-pressed=true].grade-option')||card.querySelector('.market-variant select'))?.focus({preventScroll:true});
    }
    function draw(p){
      const info=listing(p), saved=saveButton(p);
      card.dataset.productId=p.id;
      const link=productLink('product-link',p,info.name,filters);
      const photo=productLink('product-media',p,'',filters);
      photo.setAttribute('aria-label','Подробнее · '+p.title);
      photo.tabIndex=-1;
      const img=imageFor(p,'product-image',position>=2);
      if(position===0) img.fetchPriority='high';
      photo.append(img);
      const cover=node('div','market-cover');cover.append(photo,saved);
      const body=node('div','market-body');
      const title=node('h3','product-title');title.append(link);body.append(title);
      const sub=describe(p,choices);
      const meta=node('p','market-meta',sub);
      if(cray){
        const portionLabel=node('p','cray-recipe',p.preparation==='boiled'?'С укропом и сушёным апельсином':'Для домашней варки');
        body.append(portionLabel);
        const label=node('div','grade-caption');
        label.append(node('b','','Вес одного рака'),meta);body.append(label);
        const grades=node('div','grade-options');
        grades.setAttribute('role','group');grades.setAttribute('aria-label','Размер раков');
        for(const v of variants){
          const opt=button('grade-option',sizeOf(v).weight,()=>change(v));
          opt.dataset.variantId=v.id;
          opt.setAttribute('aria-pressed',String(p===v));
          opt.setAttribute('aria-label',sizeOf(v).weight+' · '+priceLabel(v));
          grades.append(opt);
        }
        body.append(grades);
      }else if(p.fish && p.available){
        body.append(fishSpec(p,variants,change,!!card.querySelector('.fish-estimate[open]')));
      }else{
        const line=node('div','market-spec');
        if(choices)line.append(variantControl(variants,p,change));
        else {
          let variant=choiceLabel(p);
          if(p.id==='p138')variant='400 г';
          if(p.id==='p135')variant='500 г';
          if(p.id==='p137'||!p.available||p.category==='podarochnye-nabory')variant='';
          if(variant)line.append(node('span','market-size',variant));
        }
        if(sub)line.append(meta);
        if(line.childElementCount)body.append(line);
      }
      body.append(priceAndAction(p));
      card.replaceChildren(cover,body);
    }
    draw(pickVariant(variants));return card;
  }

  const portions=byId('portions');
  function updatePortions(){
    if(!portions)return;
    const kind=portions.querySelector('[aria-pressed="true"]').dataset.kind;
    const match=Array.from(grid.querySelectorAll('.cray-choice')).map(el=>productFor(el.dataset.productId)).find(p=>p.preparation===kind);
    portions.hidden=!!(submittedQuery!==null||onlySaved||quick||categoryId||preparation||!match||!match.available);
    if(portions.hidden)return;
    const input=byId('party-count'), guests=Number(input.value);
    const valid=/^\d{1,3}$/.test(input.value)&&guests>0;
    input.setAttribute('aria-invalid',String(!valid));
    byId('party-error').textContent=valid?'':'Укажите число от 1 до 999.';
    byId('party-less').disabled=valid&&guests===1;
    byId('party-more').disabled=valid&&guests===999;
    for(const link of portions.querySelectorAll('[data-portion]')){
      const meal=link.dataset.portion, kilos=guests*(meal==='side' ? 0.5 : 1);
      if(!valid){
        link.removeAttribute('href');link.textContent='Выбрать вес';link.setAttribute('aria-disabled','true');continue;
      }
      const url=new URL(productUrl(match.id,cardContext()));
      url.searchParams.set('weight',kilos);
      url.searchParams.set('guests',guests);url.searchParams.set('meal',meal);
      link.href=url.href;link.removeAttribute('aria-disabled');
      link.textContent='Выбрать '+decimal.format(kilos)+' кг';
    }
  }
  if(portions){
    const count=byId('party-count');
    const step=d=>{count.value=String(Math.max(1,Math.min(999,(Number(count.value)||0)+d)));updatePortions()};
    byId('party-less').onclick=()=>step(-1);byId('party-more').onclick=()=>step(1);
    count.oninput=updatePortions;
    const kinds=portions.querySelectorAll('[data-kind]');
    for(const button of kinds)button.onclick=()=>{
      kinds.forEach(el=>el.setAttribute('aria-pressed',String(button===el)));
      updatePortions();
    };
  }

  function readFilters() {
    const params = new URL(location.href).searchParams;
    const requestedGroup = collection ? defaultGroup : params.get('group') ?? defaultGroup;
    const requestedCategory = params.get('category') || '';
    group = groups.has(requestedGroup) ? requestedGroup : '';
    const requestedPreparation = params.has('preparation') ? params.get('preparation') : requestedGroup === catalog.dataset.catalogGroup ? catalog.dataset.catalogPreparation || '' : '';
    preparation = group === 'crayfish' && ['live','boiled'].includes(requestedPreparation)
      ? requestedPreparation : '';
    const entry=categories.get(requestedCategory);
    if(!group&&entry&&!defaultGroup)group=entry.group;
    categoryId=entry?.group===group?requestedCategory:'';
    submittedQuery=params.has('q')?params.get('q').slice(0,120).trim():null;
    search.value=submittedQuery||'';
    const requestedSort = params.get('sort') || 'default';
    sort.value = sortOptions.includes(requestedSort) && Array.from(sort.options).some(option => option.value === requestedSort)
      ? requestedSort : 'default';
    showUnavailable = params.get('unavailable') === '1';
    const kind=params.get('kind');
    quick=kind&&Object.hasOwn(specific,kind)&&quickSets[group].some(([k])=>k===kind)?kind:'';
    const validPrice=k=>/^\d{1,9}(?:\.\d\d?)?$/.test(params.get(k))?params.get(k):'';
    budgetLow=validPrice('min');budgetHigh=validPrice('max');
    measure=['кг','шт.','упак.'].includes(params.get('per'))?params.get('per'):'';
    onlySaved=params.get('saved')==='1';
    mealFilter=availableMeals().includes(params.get('dish'))?params.get('dish'):'';
    fishLimit=allowsBudget()&&mealFilter!=='plate'&&Array.from(byId('fish-limit').options).some(o=>o.value===params.get('fishMax'))?params.get('fishMax'):'';
  }

  function currentFilters() {
    return {
      group, preparation, category: categoryId, q: submittedQuery||'',dish:mealFilter,fishMax:fishLimit,
      sort: sort.value === 'default' ? '' : sort.value,
      unavailable: showUnavailable ? '1' : '',kind:quick,min:budgetLow,max:budgetHigh,per:measure,saved:onlySaved?'1':''
    };
  }

  function writeFilters() {
    const url = new URL(location.href);
    for (const [key, value] of Object.entries(currentFilters())) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (catalog.dataset.catalogGroup && !group) url.searchParams.set('group', 'all');
    if (catalog.dataset.catalogPreparation && group === catalog.dataset.catalogGroup && !preparation) url.searchParams.set('preparation', 'all');
    if(submittedQuery==='')url.searchParams.set('q','');
    url.searchParams.delete('product');
    if (url.href !== location.href) history.replaceState(history.state, '', url);
    const clearWeight = document.querySelector('[data-weight-reset]');
    if (clearWeight) {
      const cleanUrl = new URL(url);
      for(const key of ['weight','guests','meal'])cleanUrl.searchParams.delete(key);
      clearWeight.href = cleanUrl.href;
    }
  }

  function comparePrice(first, second, descending) {
    if(fishLimit)return (descending?-1:1)*(wholePrice(first)-wholePrice(second));
    if (first.price === null) return second.price === null ? 0 : 1;
    if (second.price === null) return -1;
    return descending ? second.price - first.price : first.price - second.price;
  }

  function sortFamilies(){
    if(!['unit-asc','price-asc','price-desc'].includes(sort.value))return;
    const positions=new Map();
    matches.forEach((p,i)=>{const key=listing(p).family;if(!positions.has(key))positions.set(key,i)});
    cards.sort((a,b)=>{
      const x=pickVariant(a),y=pickVariant(b);
      const diff=sort.value==='unit-asc'?comparePacks(x,y):comparePrice(x,y,sort.value==='price-desc');
      return diff||positions.get(listing(x).family)-positions.get(listing(y).family);
    });
  }
  function render(append = false) {

    const query=findProducts(submittedQuery||'');
    const searching=submittedQuery!==null;
    searchWeight=query.weight;
    const found=catalogItems.filter(p=>!searching||query.scores.has(p.id));
    const base=found.filter(inScope);
    const scoped=base.filter(matchesMeal);
    matches=scoped.filter(p=>showUnavailable||p.available);
    if(searching)matches.sort((a,b)=>query.scores.get(b.id)-query.scores.get(a.id));
    if (sort.value === 'name') matches.sort((a, b) => alphabet.compare(a.title, b.title));
    if (sort.value === 'default' && !categoryId && !searching && !quick) {
      const first = (firstProducts[group || 'all'] || []).map(productFor).filter(product => matches.includes(product));
      matches = first.concat(matches.filter(product => !first.includes(product)));
    }

    if(sort.value==='default'&&(group==='crayfish'||defaultGroup==='crayfish'))matches.sort((a,b)=>Number(b.preparation==='boiled')-Number(a.preparation==='boiled'));
    cards=groupItems(matches);
    cards.forEach(family=>{if(family.length>1)family.sort((a,b)=>alphabet.compare(choiceLabel(a),choiceLabel(b)))});
    syncPackSort();sortFamilies();
    const start=append?grid.querySelectorAll(".product-card").length:0;
    const fresh=cards.slice(start,shown).map((variants,i)=>productCard(variants,start+i));
    if(append)grid.append(...fresh);else grid.replaceChildren(...fresh);
    syncListing();
    if(portions) {
      const spices=grid.querySelector('.spice-line');
      if(spices)spices.before(portions);else grid.after(portions);
    }
    grid.dataset.layout=defaultGroup==='crayfish'?(cards.filter(v=>isWeighedCrayfish(v[0])).length===1?'comparison':'crayfish'):'standard';
    updatePortions();
    activeFilters();
    const canBuy=matches.some(p=>p.available);
    const blocked=!canBuy&&(mealFilter||fishLimit)&&(!searching||base.some(p=>p.available));
    const elsewhere=!collection&&searching&&!canBuy&&!blocked&&found.some(p=>p.available);
    let message='';
    if (!canBuy) {
      if(blocked)message='Нет подходящих вариантов. Измените выбор или снимите фильтр.';
      else if(searching&&!query.terms.length)message='Введите название продукта или позвоните нам.';
      else if(onlySaved)message='В избранном нет подходящих товаров.';
      else if(elsewhere)message='Нашли подходящие товары в других разделах каталога.';
      else if(scoped.length)message='Этот товар временно недоступен.';
      else message='По вашему запросу ничего не нашли.';
    } else {
      message=plural(cards.length)+(matches.length!==cards.length?' · '+plural(matches.length,['вариант','варианта','вариантов']):'');
      if(query.correction)message+=' · Поиск по запросу «'+query.correction+'»';
    }
    if(canBuy&&query.onlyIngredients)message+=' · Совпадение в составе';
    if(submittedQuery)message='Запрос «'+submittedQuery+'» · '+message;
    if(sort.value==='unit-asc')message+=' · Сравниваем цены за 100 г';
    if(sort.value.startsWith('price-')&&canBuy){
      const units=new Set(matches.filter(p=>p.available).map(p=>p.unit));
      const basis=units.size===1?{'кг':'килограмм','шт.':'штуку','упак.':'упаковку'}[units.values().next().value]:null;
      message+=' · Сравниваем цены за '+(fishLimit?'целую рыбу по максимальному весу':basis||'килограмм, штуку или упаковку');
    }
    status.textContent=message;
    byId('product-request').hidden=blocked||!searching||elsewhere||canBuy&&!query.onlyIngredients;
    searchAdvice(query,elsewhere?found:matches,elsewhere);
    if(append&&shown>=cards.length&&document.activeElement===more&&fresh.length)fresh[0].querySelector('.product-link').focus({preventScroll:true});
    more.hidden=shown>=cards.length;
    if(!more.hidden)more.textContent='Показать ещё '+Math.min(pageSize,cards.length-shown)+' · '+shown+' из '+cards.length;
  }

  function updateFilters() {
    shown = pageSize;
    writeFilters();
    render();
  }

  function productFor(id) {
    return products.get(String(id));
  }

  function heading(title, id, className) {
    const element = node('h2', className, title);
    element.id = id;
    element.tabIndex = -1;
    return element;
  }

  function showDialog(dialog, title) {
    if (!dialog.open) dialog.showModal();
    title.focus({ preventScroll: true });
    dialog.scrollTop = 0;
  }

  // Only the last few product identifiers stay in the current tab.
  function wireRecent(){
    const section=byId('recent-products');
    if(!section)return;
    const key='fc-recent-products-v1';
    function draw(record){
      const current=productPage?.dataset.productPurchase;
      let ids=[];
      try{
        const saved=JSON.parse(sessionStorage.getItem(key)||'[]');
        if(Array.isArray(saved))ids=[...new Set(saved.filter(id=>typeof id==='string'&&productFor(id)?.available))].slice(0,5);
        if(record&&productFor(current)?.available){
          ids=[current,...ids.filter(id=>id!==current)].slice(0,5);
          sessionStorage.setItem(key,JSON.stringify(ids));
        }
      }catch{}
      section.replaceChildren();
      ids=ids.filter(id=>id!==current&&inCollection(id)).slice(0,4);
      section.hidden=!ids.length;
      if(!ids.length)return;
      const top=node('div','recent-heading'),title=node('h2','','Вы смотрели');
      title.id='recent-title';
      const clear=button('recent-clear','Очистить',()=>{
        try{sessionStorage.removeItem(key)}catch{}
        section.replaceChildren();section.hidden=true;
      });
      clear.setAttribute('aria-label','Очистить недавно просмотренные товары');
      top.append(title,clear);
      const list=node('div','recent-items');
      for(const id of ids){
        const p=productFor(id),link=productLink('recent-card',p,'',collection?cardContext():null);
        const info=window.fishCityCards?.[id];
        const name=info?[info.name,info.variant].filter(Boolean).join(' · '):itemTitle(p);
        link.append(imageFor(p,'recent-image',true),node('strong','',name),node('span','',priceLabel(p)));
        list.append(link);
      }
      section.append(top,list);
    }
    draw(true);
    addEventListener('pageshow',e=>{if(e.persisted)draw(true)});
    document.addEventListener('fishcity:view',()=>draw(true));
  }

  function updateProductPage() {
    let returnLink = productPage.parentElement.querySelector('[data-product-catalog]');
    const here = new URL(location.href);
    const back = new URL('catalog.html#catalog', siteRoot);
    for (const key of filterKeys) {
      const value = here.searchParams.get(key);
      if (value) back.searchParams.set(key, key === 'q' ? value.slice(0, 120) : value);
    }
    if (!here.searchParams.has('q') && selectedWeight && isWeighedCrayfish(productFor(productPage.dataset.productPurchase))) back.searchParams.set('weight', selectedWeight);
    if (here.searchParams.has('section')) {
      const page = here.searchParams.get('section');
      if (Object.hasOwn(collections, page)) {
        back.pathname = new URL(page + '.html',siteRoot).pathname;
        back.searchParams.set('variant',productPage.dataset.productPurchase);
        returnLink.textContent = collections[page];
        returnLink.nextElementSibling.after(returnLink);
      } else if ([...Object.values(routes),'varenye-raki','zhivye-raki'].includes(page)) {
        back.pathname = new URL(page + '.html',siteRoot).pathname;
        const category = returnLink.nextElementSibling;
        if (category.pathname === back.pathname) {
          // The category itself is the return link, with the original filters.
          category.setAttribute('data-product-catalog','');
          returnLink.removeAttribute('data-product-catalog');
          returnLink = category;
        } else {
          returnLink.textContent = page === 'varenye-raki' ? 'Варёные раки' :
            page === 'zhivye-raki' ? 'Живые раки' : 'Каталог';
          category.after(returnLink);
        }
      }
    }
    returnLink.href = back.href;

    document.dispatchEvent(new CustomEvent('fishcity:ready', {detail: {
      productFor, countUnit, stepFor, readQuantity, rangeCents, selectedWeight, maxQuantity,
      sizeOf, portion, fishEstimate, currency, decimal, variantKey, roeOptions, node, button, imageFor,
      quantityOf: key => order.get(key), setOrderQuantity, openOrder, orderDialog, siteRoot,
      zones, zoneId: () => zone, isPickup: () => pickup, chooseZone
    }}));
  }

  function rememberCatalogPosition(event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    const link = event.target.closest('a.product-link, a.product-media');
    if (!link) return;
    const card = link.closest('[data-product-id]');
    const previous = { url: location.href, shown, variants:[...selections.values()], top: window.scrollY, product: card.dataset.productId };
    history.replaceState({ ...history.state, fishCityCatalog: previous }, '');
  }

  function catalogPosition() {
    const saved = history.state?.fishCityCatalog;
    const navigation = performance.getEntriesByType('navigation')[0];
    return navigation?.type === 'back_forward' && saved?.url === location.href &&
      Number.isInteger(saved.shown) && saved.shown >= pageSize && Number.isFinite(saved.top)
      ? saved : null;
  }

  function restoreCatalogPosition(saved) {
    requestAnimationFrame(() => {
      const card = Array.from(grid.children).find(item => item.dataset.productId === saved.product);
      card?.querySelector('.product-link')?.focus({ preventScroll: true });
      window.scrollTo({ top: saved.top, behavior: 'instant' });
    });
  }

  const oldItems = new Map();
  function readOrder() {
    oldItems.clear();
    try {
      const stored = JSON.parse(localStorage.getItem(orderKey) || '{}');
      return new Map(Object.entries(stored).flatMap(([id, raw]) => {
        const product = skuFor(id);
        if (!product) return [];
        if (!product.available) { oldItems.set(id,raw); return []; }
        // Earlier carts stored kg for whole fish. Never reinterpret e.g. 5 kg as five fish.
        const quantity = readQuantity(product.fish ? raw?.pieces : raw, countUnit(product));
        if (quantity === null) oldItems.set(id,raw);
        return quantity === null ? [] : [[id, quantity]];
      }));
    } catch {
      return new Map();
    }
  }

  function saveOrder() {
    try {
      const saved = new Map(oldItems);
      for (const [id,qty] of order) saved.set(id, skuFor(id).fish ? { pieces: qty } : qty);
      localStorage.setItem(orderKey, JSON.stringify(Object.fromEntries(saved)));
    } catch {
      // The current list still works when browser storage is restricted.
    }
  }

  function setOrderQuantity(id, quantity) {
    if (!skuFor(id) || (quantity !== 0 && (!skuFor(id).available || readQuantity(quantity, countUnit(skuFor(id))) === null))) return;
    oldItems.delete(id);
    if (quantity === 0) order.delete(id);
    else order.set(id, quantity);
    if(!order.size&&!oldItems.size){draft={};reviewStamp='';if(pickup)setPickup(false)}
    saveOrder();
    updateOrderMarkers();
    document.dispatchEvent(new Event('fishcity:orderchange'));
  }

  // Reuse the store checkout. An estimate must never replace a cart quantity silently.
  const offerButton = byId('consult-checkout');
  function selectedOffer() {
    if (!offerButton || !collection || catalogState !== 'ready') return null;
    const {offerItem:id,count,zone:destination} = offerButton.dataset;
    const product = productFor(id);
    if (!product?.available || !inCollection(id) || !['minsk','belarus'].includes(destination)) return null;
    const quantity = readQuantity(count,countUnit(product));
    if (quantity === null) return null;
    return {id,quantity,destination,conflict:order.has(id) && order.get(id)!==quantity};
  }
  function updateOffer() {
    if (!offerButton) return;
    const offer = selectedOffer();
    offerButton.disabled = !offer;
    const note = byId('consult-cart-note');
    if (!offer) note.textContent = 'Проверяем наличие и цену…';
    else if (offer.conflict) note.textContent = 'В корзине уже есть этот товар в другом количестве. Проверьте количество в корзине перед оформлением.';
    else if (pickup) note.textContent = 'Для этого товара нужна доставка. Проверьте способ получения в корзине.';
    else if (order.size > Number(order.has(offer.id)) || oldItems.size) note.textContent = 'Здесь показана стоимость выбранного товара с доставкой. Проверьте весь заказ в корзине.';
    else note.textContent = '';
  }
  // The shortcut shares the header's cart and follows the visible page, including history restores.
  let updateFloatingCart;
  function addFloatingCart(headerButton) {
    const shortcut=button('fc-floating-cart','',event=>openOrder(event.currentTarget));
    const badge=node('span','fc-floating-count','0');
    shortcut.hidden=true;
    shortcut.setAttribute('aria-haspopup','dialog');
    shortcut.setAttribute('aria-controls',orderDialog.id);
    shortcut.append(headerButton.querySelector('svg').cloneNode(true),node('span','fc-floating-label','Корзина'),badge);
    document.body.append(shortcut);

    let pastHeader=false, items=0;
    const sync=()=>{ shortcut.hidden=!items||!pastHeader; };
    function checkHeader(){
      pastHeader=headerButton.getBoundingClientRect().bottom<=0;
      sync();
    }
    if('IntersectionObserver' in window){
      new IntersectionObserver(checkHeader).observe(headerButton);
    }else{
      window.addEventListener('scroll',checkHeader,{passive:true});
      window.addEventListener('resize',checkHeader);
    }
    window.addEventListener('pageshow',checkHeader);
    checkHeader();
    return count=>{
      items=count;
      badge.textContent=count;
      shortcut.setAttribute('aria-label','Корзина, позиций: '+count);
      sync();
    };
  }

  function updateOrderMarkers() {
    updateOffer();
    const count = order.size + oldItems.size;
    if (orderCount.textContent !== String(count)) orderCount.textContent = count;
    updateFloatingCart?.(count);
    for (const link of orderLinks) link.setAttribute('aria-label', 'Корзина, позиций: ' + count);

    for (const control of document.querySelectorAll('[data-card-order-product]')) updateCardOrder(control);
    for (const control of document.querySelectorAll('[data-fast-buy]')) {
      const id = control.dataset.fastBuy;
      control.hidden = !productFor(id)?.available;
      control.textContent = order.has(id) ? 'Открыть корзину' : 'В корзину';
    }
  }

  function rangeLabel([low,high]) {
    const value = cents => currency.format(cents / 100);
    return (high === null ? 'от ' + value(low) : high === low ? value(low) : value(low) + '–' + value(high)) + ' BYN';
  }
  function fishEstimate(product, quantity) {
    const range=rangeCents(product,quantity);
    if(!range)return 'После взвешивания';
    const [lo,hi]=range;
    const value=cents=>cents%100===0?decimal.format(cents/100):currency.format(cents/100);
    return (hi===null?'от '+value(lo):'≈ '+value(lo)+'–'+value(hi))+' BYN';
  }
  function lineAmount(product, quantity) {
    const range = rangeCents(product, quantity);
    return range ? rangeLabel(range) : product.fish ? 'После взвешивания' : 'Цена по запросу';
  }
  function orderSummary() {
    let low = 0, high = 0, missing = 0;
    for (const [id, quantity] of order) {
      const amount = rangeCents(skuFor(id), quantity);
      if (!amount) { missing++; continue; }
      low += amount[0];
      high = high === null || amount[1] === null ? null : high + amount[1];
    }
    const title = missing && missing < order.size ? 'Известная часть суммы' : 'Товары';
    const value = missing === order.size ? 'Уточнить при заказе' : rangeLabel([low,high]);
    const shipping = zones[zone];
    const fee = pickup ? 'По согласованию' : 'от ' + shipping.fee + ' BYN';
    const estimate = pickup ? value : missing ? 'Уточнить при заказе' : rangeLabel([low + shipping.fee * 100, null]);
    return { title, value, fee, estimate };
  }
  // The checkout draft lives in this document only. Only quantities and variant
  // keys are part of the saved shopping list.
  let checkoutStep = 0;
  let draft = {};
  const pickupAddress = 'Минск, ул. Киевская, 12';
  function canCollect() {
    return order.size > 0 && Array.from(order.keys()).every(k => isWeighedCrayfish(skuFor(k)));
  }
  function pickupConflict() { return pickup && order.size>0 && !canCollect(); }
  function shippingHint() {
    if (pickupConflict()) return 'Самовывоз можно согласовать для раков. Уберите другие товары, выберите доставку для всего заказа или позвоните нам.';
    if (pickup) return pickupAddress + '. Пн–сб, 9:00–19:30. Самовывоз по согласованию. Уточните время до поездки.';
    return zones[zone].copy;
  }
  function refreshShipping() {
    const price = byId('order-estimate');
    if (!price) return;
    const totals = orderSummary();
    const invalid = orderContent.querySelector('.order-quantity-input[aria-invalid="true"]');
    price.textContent = invalid ? 'Проверьте количество' : totals.estimate;
    if (!invalid && !oldItems.size && !orderContent.querySelector('select:invalid')) byId('cart-error').textContent='';
    byId('goods-sum').textContent = invalid ? '—' : totals.value;
    byId('order-fee').textContent = pickupConflict() ? 'Уточните получение' : totals.fee;
    byId('fee-label').textContent = pickup ? 'Самовывоз' : 'Доставка';
    byId('due-label').textContent = pickup ? 'За товары' : 'С доставкой';
    byId('order-payment').textContent = shippingHint();
  }
  function shippingPanel() {
    const el = node('section','fc-receive');
    const label = node('label','','Способ получения');
    label.htmlFor = 'order-zone';
    const select = node('select','');
    select.id = label.htmlFor;
    select.append(new Option('Курьер · Минск','minsk'), new Option('Другой город Беларуси','belarus'));
    const collect = new Option(canCollect() ? 'Самовывоз раков' : 'Самовывоз · только раки','pickup');
    collect.disabled = !canCollect();
    select.append(collect);
    select.value = pickup ? 'pickup' : zone;
    select.addEventListener('change',() => {
      setPickup(select.value === 'pickup');
      if (!pickup) chooseZone(select.value);

      if (checkoutStep === 1 || el.classList.contains('fc-conflict')) {
        const offset = orderContent.querySelector('.fc-cart-scroll').scrollTop;
        renderOrder();
        orderContent.querySelector('.fc-cart-scroll').scrollTop = offset;
        byId('order-zone').focus({preventScroll:true});
      } else refreshShipping();
    });
    const note = node('p','fc-hint',shippingHint()); note.id = 'order-payment';
    el.append(label,select,note);
    if (pickupConflict()) {
      el.classList.add('fc-conflict');
      note.setAttribute('role','alert');
      if (order.size > 1 && Array.from(order.keys()).every(k => k==='p16' || isWeighedCrayfish(skuFor(k)))) {
        el.append(button('fc-text-link','Убрать специи и оставить самовывоз',()=>{
          setOrderQuantity('p16',0); renderOrder(); byId('order-zone').focus();
        }));
      }
    } else if (collect.disabled) {
      const hint = node('small','fc-hint','Самовывоз доступен только для отдельного заказа раков.');
      hint.id = 'pickup-note';
      select.setAttribute('aria-describedby',hint.id);
      el.append(hint);
    }
    return el;
  }
  function itemTitle(product) {
    if (product.fish) {
      const name=product.title.split(/\s\d/)[0].replace('Осетр','Осётр')
        .replace('охлажд.',product.title.startsWith('Форель')?'охлаждённая':'охлаждённый');
      return name+(/Вид разделки: потрошеный/.test(product.details)?' · потрошёная':'');
    }
    if (!isWeighedCrayfish(product)) return boxTitles.get(product.id) || product.title;
    return (product.preparation === 'live' ? 'Живые раки' : 'Варёные раки') + ' · ' + sizeOf(product).weight;
  }
  function replaceRoe(key, type) {
    const p = skuFor(key), next = variantKey(p.id,type);
    if (key === next || !roeOptions.get(p.id)?.includes(type)) return;
    const sum = (order.get(next) || 0) + order.get(key);
    if (sum > maxQuantity) {
      byId('cart-error').textContent = 'Сначала уменьшите количество боксов этого вида.';
      renderVariantError(key);
      return;
    }
    order.delete(key);
    setOrderQuantity(next,sum);
    renderOrder();
    orderContent.querySelector('[data-order-id="' + next + '"] select')?.focus({preventScroll:true});
  }
  function renderVariantError(key) {
    orderContent.querySelector('[data-order-id="' + key + '"] select').value = variantOf(key);
  }
  function fishCaptionParts(p,qty){
    const size=fishSize(p);
    const one=size?'Вес одной рыбы '+size.replace(' ','\u00a0'):'Вес уточним после взвешивания';
    const rate=currency.format(p.price)+'\u00a0BYN/кг';
    const total=size && qty>1?'Общий вес '+portion(p,qty).replaceAll(' ','\u00a0'):'';
    return [one,rate,total].filter(Boolean);
  }
  function orderRow(key, quantity) {
    const product = skuFor(key);
    const row = node('li', 'order-item');
    row.dataset.orderId = key;
    const copy = node('div', 'fc-line-name');
    const link = productLink('fc-line-title',product,itemTitle(product),variantOf(key) ? {roe:variantOf(key)} : {});
    copy.append(link);
    const caption = node('p','fc-hint');
    function updateCaption(qty) {
      if (isWeighedCrayfish(product)) {
        const url = new URL(link.href);
        url.searchParams.set('weight',qty);
        link.href = url.href;
      }
      if(product.fish){
        const [one,rate,total]=fishCaptionParts(product,qty);
        caption.replaceChildren(one,node('br'),rate);
        if(total)caption.append(' · ',total);
        return;
      }
      const detail = portion(product,qty) || product.format;
      caption.textContent = [detail,priceLabel(product)].filter(Boolean).join(' · ');
    }
    updateCaption(quantity);
    copy.append(caption);
    const types = roeOptions.get(product.id);
    if (types) {
      const variant = node('select','fc-variant');
      variant.setAttribute('aria-label','Икра для набора ' + productName(product));
      if (!variantOf(key)) variant.append(new Option('Выберите икру',''));
      for (const type of types) variant.append(new Option('Икра · ' + roeLabels[type], type));
      variant.value = variantOf(key);
      variant.required = true;
      variant.addEventListener('change',()=>replaceRoe(key,variant.value));
      copy.append(variant);
    }
    const controls = node('div', 'fc-line-controls');
    const label = node('label', 'order-quantity-label');
    const input = node('input', 'order-quantity order-quantity-input');
    input.type = 'text';
    const unit = countUnit(product), step = stepFor(product);
    input.inputMode = unit === 'кг' ? 'decimal' : 'numeric';
    input.value = decimal.format(quantity);
    input.maxLength = 8;
    input.setAttribute('aria-label', 'Количество: ' + productName(product));
    label.append(input, node('span', '', unit));
    const change = delta => {
      input.value = decimal.format(Math.min(maxQuantity, Math.max(step, (readQuantity(input.value,unit) || order.get(key)) + delta)));
      updateQuantity();
    };
    const minus = button('order-step','−',() => change(-step));
    const plus = button('order-step','+',() => change(step));
    minus.setAttribute('aria-label','Уменьшить количество ' + productName(product));
    plus.setAttribute('aria-label','Увеличить количество ' + productName(product));
    minus.disabled = quantity <= step;
    plus.disabled = quantity >= maxQuantity;
    const picker = node('div','basket-picker');
    picker.append(minus,label,plus);
    const error = node('p', 'order-error', '');
    error.id = 'quantity-error-' + key;
    error.hidden = true;
    error.setAttribute('aria-live', 'polite');
    const amount = node('strong', 'order-line-price', lineAmount(product, quantity));

    function updateQuantity() {
      const next = readQuantity(input.value, unit);
      minus.disabled = next !== null && next <= step;
      plus.disabled = next !== null && next >= maxQuantity;
      if (next === null) {
        error.textContent = invalidQuantity(unit);
        error.hidden = false;
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', error.id);
        amount.textContent = '—';
        refreshShipping();
        return false;
      }
      error.hidden = true;
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
      if (order.get(key) !== next) setOrderQuantity(key, next);
      amount.textContent = lineAmount(product, next);
      updateCaption(next);
      refreshShipping();
      return true;
    }

    input.addEventListener('input', updateQuantity);
    input.addEventListener('change', () => {
      if (updateQuantity()) input.value = decimal.format(order.get(key));
    });
    const remove = button('fc-remove', '×', () => {
      setOrderQuantity(key, 0);
      renderOrder();
      byId('order-title').focus({ preventScroll: true });
    });
    remove.setAttribute('aria-label', 'Убрать из корзины ' + productName(product));
    controls.append(picker,amount);
    row.append(imageFor(product, 'fc-cart-photo'),copy,remove,controls,error);
    return row;
  }

  function localDateTime() {
    const parts = new Intl.DateTimeFormat('sv-SE', {
      timeZone:'Europe/Minsk',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(v => [v.type, v.value]));
    return {day:values.year+'-'+values.month+'-'+values.day, time:values.hour+':'+values.minute};
  }
  function checkoutFields() {
    const panel = node('section','fc-fields');
    const now = localDateTime();
    const addressKey = zone === 'minsk' ? 'minskAddress' : 'otherAddress';
    function field(name,label,type,placeholder,required=false,wide=false) {
      const item = node('label','fc-entry' + (wide ? ' fc-wide' : ''));
      const input = node(type==='textarea'?'textarea':'input','');
      input.id='co-'+name;
      if (type !== 'textarea') input.type=type;
      input.autocomplete = ({name:'name',phone:'tel',city:'address-level2',address:'street-address'})[name] || 'off';
      const key = name === 'address' ? addressKey : name;
      input.value = draft[key] || '';
      input.required = required;
      if (type!=='tel') input.maxLength = type==='textarea' ? 350 : name==='address' ? 160 : 64;
      input.placeholder=placeholder;
      const problem = node('small','fc-error');
      problem.id='error-'+name;
      input.setAttribute('aria-describedby',problem.id);
      input.addEventListener('input', () => {
        draft[key]=input.value;
        input.removeAttribute('aria-invalid');
        problem.textContent='';
      });
      item.append(node('span','',label + (required ? ' *' : '')),input,problem);
      panel.append(item);
      return input;
    }
    panel.append(node('h3','fc-wide','Контакты'));
    field('name','Имя','text','Как к вам обращаться');
    field('phone','Телефон','tel','+375 XX XXX-XX-XX',true);
    panel.append(node('h3','fc-wide fc-method-title',pickup?'Самовывоз':'Доставка'));
    if (!pickup) {
      if (zone==='belarus') field('city','Город','text','Например, Гродно',true,true);
      field('address',zone==='minsk'?'Адрес в Минске':'Адрес или место встречи','text',
        zone==='minsk'?'Улица, дом, квартира':'Где удобно получить заказ',true,true);
    }
    const date = field('date','Желаемая дата','date','');
    date.min=now.day;
    const time=field('time','Желаемое время','time','');
    if (pickup) { time.min='09:00'; time.max='19:30'; }
    panel.append(node('p','fc-hint fc-wide','Дату и время можно не указывать. Точное время согласуем по телефону.'));
    field('note','Комментарий','textarea','Например, подарок к семейному ужину',false,true);
    panel.append(node('small','fc-hint fc-wide','* Обязательные поля.'));
    return panel;
  }
  function validDetails() {
    const now = localDateTime();
    let first;
    function check(key,problem) {
      const field = byId('co-'+key);
      if (!field) return;
      field.setAttribute('aria-invalid',String(Boolean(problem)));
      byId('error-'+key).textContent=problem || '';
      if (problem && !first) first=field;
    }
    draft.phone=byId('co-phone').value;
    check('phone',window.fishCityPhone(draft.phone).error);
    const city=normalized(String(draft.city||'').replace(/і/giu,'и'));
    const minsk=/^(?:(?:г|город|горад|city|беларусь|рб) )?(?:минск|minsk)(?: г| беларусь| by)?$/u;
    check('city',minsk.test(city) ?
      'Для Минска в пределах МКАД выберите «Курьер · Минск». Для пригорода укажите населённый пункт.' :
      (draft.city||'').replace(/[^а-яёa-zіў]/giu,'').length<2 ? 'Укажите город' : '');
    check('address', (byId('co-address')?.value || '').trim().length<4 ? 'Укажите место получения' : '');
    const day = draft.date || '';
    const time = draft.time || '';
    check('date', byId('co-date').validity.badInput ? 'Проверьте дату' : !day && time ? 'Выберите дату для этого времени' :
      day && day<now.day ? 'Выберите сегодня или позже' :
      pickup && day && new Date(day+'T12:00:00Z').getUTCDay()===0 ? 'Самовывоз с понедельника по субботу' : '');
    check('time', byId('co-time').validity.badInput ? 'Проверьте время' : time && day===now.day && time<=now.time ?
      'Укажите будущее время' : pickup && time && (time<'09:00'||time>'19:30') ? 'Самовывоз с 9:00 до 19:30' : '');
    if (first) { first.focus(); first.closest('label').scrollIntoView({block:'center'}); }
    return !first;
  }
  // Only fields required for the chosen fulfilment method enter the payload.
  function buildOrderDraft() {
    const value = key => (draft[key] || '').trim();
    return {
      version:1, currency:'BYN',
      items:Array.from(order, ([key,qty]) => {
        const product = skuFor(key);
        return {productId:product.id, quantity:qty, unit:countUnit(product), roe:variantOf(key)||null};
      }),
      customer:{name:value('name'),phone:window.fishCityPhone(value('phone')).number},
      receiving:{method:pickup?'pickup':zone,city:pickup || zone==='minsk'?'Минск':value('city'),
        address:pickup?pickupAddress:value(zone==='minsk'?'minskAddress':'otherAddress'),preferredDate:value('date'),preferredTime:value('time'),timeZone:'Europe/Minsk'},
      note:value('note')
    };
  }
  function reviewPanel() {
    const model = buildOrderDraft();
    const panel = node('section','fc-review');
    const info = node('div','fc-review-info');
    const {method,city,address,preferredDate:day,preferredTime:time} = model.receiving;
    function pair(label,content) {
      const pair = node('div','fc-pair');
      pair.append(node('span','fc-hint',label),node('strong','',content));
      info.append(pair);
    }
    pair('Контакт',[model.customer.name,model.customer.phone].filter(Boolean).join(' · '));
    pair(method==='pickup'?'Самовывоз':'Получение',method==='pickup'?address:city+', '+address);
    pair('Желаемое время',day ? day.split('-').reverse().join('.') + (time?' к '+time:'') + ' · по согласованию' : 'По согласованию');
    if (model.note) pair('Комментарий',model.note);
    info.append(button('fc-text-link','Изменить данные',()=>goToStep(1)));
    panel.append(info,node('h3','','Состав заказа'));
    for (const item of model.items) {
      const product = productFor(item.productId);
      const row = node('div','fc-review-line');
      const copy = node('div','');
      const variant = variantLabel(variantKey(product.id,item.roe));
      copy.append(node('strong','',itemTitle(product)),
        node('p','fc-hint',[variant, decimal.format(item.quantity)+' '+item.unit,product.fish?fishCaptionParts(product,item.quantity).join(' · '):portion(product,item.quantity)].filter(Boolean).join(' · ')));
      row.append(imageFor(product,'fc-cart-photo'),copy,node('strong','',lineAmount(product,item.quantity)));
      panel.append(row);
    }
    panel.append(button('fc-text-link','Изменить корзину',()=>goToStep(0)));
    return panel;
  }
  function canProceed() {
    const invalid = orderContent.querySelector('.order-quantity-input[aria-invalid="true"],select:invalid');
    const error = byId('cart-error');
    if (pickupConflict()) {
      error.textContent='Уточните способ получения для всего заказа.';
      byId('order-zone').focus();
      return false;
    }
    if (invalid || oldItems.size) {
      error.textContent = oldItems.size ? 'Проверьте товары в корзине.' :
        invalid.tagName==='SELECT' ? 'Выберите икру для каждого бокса.' : 'Уточните количество товара.';
      (invalid || orderContent.querySelector('.cart-review a'))?.focus();
      return false;
    }
    return order.size>0;
  }
  // Dialog history contains navigation metadata only. Draft contacts stay in this closure.
  const pageId=crypto.randomUUID?.()||String(performance.timeOrigin);
  let returnY=0, reviewStamp='', leaving=false, closedByPop=false;
  let receipt='', sending=false, issue='', recovery=null;
  const channel=features.checkoutPath;
  const online=Boolean(channel && crypto.randomUUID && /^\/(?!\/)/.test(channel) && new URL(channel,location.href).origin===location.origin);
  const pendingKey='fish-city-checkout-attempt';
  if(online)try{recovery=JSON.parse(sessionStorage.getItem(pendingKey))}catch{}
  function rememberAttempt(value){
    recovery=value;
    try{
      if(value)sessionStorage.setItem(pendingKey,JSON.stringify(value));
      else sessionStorage.removeItem(pendingKey);
    }catch{}
  }
  const basketStamp=()=>JSON.stringify([[...order],pickup?'pickup':zone,draft]);
  const entry=()=>history.state?.fcCart;
  const owns=record=>record?.page===pageId;
  function pushStep(step){
    const depth=owns(entry())?entry().depth+1:1;
    history.pushState({...history.state,fcCart:{page:pageId,depth,step}},'');
  }
  function showStep(step){
    const direction=Math.sign(step-checkoutStep);
    checkoutStep=step;
    const heading=renderOrder();
    showDialog(orderDialog,heading);
    if(direction)effect(orderContent.querySelector('.fc-cart-scroll'),
      [{transform:'translateX('+6*direction+'px)',opacity:.75},{transform:'none',opacity:1}],180);
  }
  function goToStep(step){
    if(!online||sending||recovery||leaving||receipt)return;
    if(step<checkoutStep){
      if(owns(entry())&&entry().step===checkoutStep&&entry().depth===checkoutStep+1){
        leaving=true;
        history.go(step-checkoutStep);
      }else if(owns(entry())&&entry().depth>1&&step===0){leaving=true;history.go(1-entry().depth)}
      else showStep(step);
      return;
    }
    if(step!==checkoutStep+1||!canProceed()||(step===2&&!validDetails()))return;
    issue='';
    if(step===2)reviewStamp=basketStamp();
    pushStep(step);
    showStep(step);
  }
  function restorePage(){
    window.scrollTo({top:returnY,behavior:'instant'});
    focusOpener(orderOpener,orderLinks[0]);
  }
  let handledPop=null;
  function onCartHistory(event){
    if(!orderDialog.open&&!owns(event.state?.fcCart)&&!leaving)return;
    handledPop=event;
    leaving=false;
    const state=event.state?.fcCart;
    if(owns(state)){
      if(!orderDialog.open&&catalogState!=='ready')return;
      if(!order.size&&!recovery&&!receipt){
        if(orderDialog.open){closedByPop=true;orderDialog.close()}
        return;
      }
      const max=!online||oldItems.size||pickupConflict()||
        Array.from(order.keys()).some(k=>roeOptions.has(skuFor(k).id)&&!variantOf(k))?0:reviewStamp===basketStamp()?2:1;
      showStep(Math.min(state.step,max));
    }else if(orderDialog.open){
      closedByPop=true;
      orderDialog.close();
    }
    if(!owns(state)&&!orderDialog.open&&orderOpener)requestAnimationFrame(restorePage);
  }

  // Only an opaque id and SKU/quantity pairs survive an interrupted connection.
  // Never POST an ambiguous attempt again. Reconcile it through GET first.
  async function submitOrder(){
    if(!online||sending||receipt)return;
    const check=Boolean(recovery);
    if(!check){
      if(checkoutStep!==2||!canProceed()||reviewStamp!==basketStamp())return;
      rememberAttempt({id:crypto.randomUUID(),lines:[...order]});
    }
    const attempt=recovery;
    sending=true;issue='';
    if(orderDialog.open)showStep(checkoutStep);
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),15000);
    let result;
    try{
      const request={signal:controller.signal,cache:'no-store',redirect:'error',headers:{Accept:'application/json'}};
      if(!check){
        const model=buildOrderDraft();
        // Contact fields are present only in the POST body.
        for(const item of model.items)item.expectedUnitPrice=productFor(item.productId).price;
        request.method='POST';
        request.headers['Content-Type']='application/json';
        request.headers['Idempotency-Key']=attempt.id;
        request.body=JSON.stringify({...model,attemptId:attempt.id});
      }
      const response=await fetch(channel+(check?'/'+encodeURIComponent(attempt.id):''),request);
      const body=await response.json();
      const refusal=[409,422].includes(response.status)&&['corrections','rejected'].includes(body?.status);
      if((response.ok||refusal)&&body?.attemptId===attempt.id)result=body;
    }catch{/* Retain the attempt on cancellation, timeout, offline or an unreadable response. */}
    finally{clearTimeout(timeout);sending=false}
    if(result?.status==='accepted'&&['string','number'].includes(typeof result.orderId)&&String(result.orderId).trim()){
      receipt=String(result.orderId);
      for(const [key,qty] of attempt.lines){
        const left=(order.get(key)||0)-qty;
        if(left>0)order.set(key,left);else order.delete(key);
      }
      draft={};reviewStamp='';rememberAttempt(null);
      if(!order.size&&pickup)setPickup(false);
      saveOrder();updateOrderMarkers();
      document.dispatchEvent(new Event('fishcity:orderchange'));
      if(orderDialog.open)showStep(0);
      return;
    }
    if(result&&['corrections','rejected'].includes(result.status)){
      rememberAttempt(null);
      issue=result.message||'Проверьте состав и данные заказа.';
      let step=result.fields?1:0;
      const changes=[];
      for(const change of result.prices||[]){
        const product=productFor(change.productId);
        if(!product||!Number.isFinite(change.price)||change.price<=0)continue;
        changes.push(product.title+' · '+currency.format(product.price)+' → '+currency.format(change.price)+' BYN');
        product.price=change.price;
      }
      if(changes.length){
        step=0;issue='Цена изменилась. '+changes.join('. ')+'. Проверьте сумму и подтвердите заказ заново.';
        document.dispatchEvent(new Event('fishcity:orderchange'));
      }
      reviewStamp='';
      if(orderDialog.open){
        showStep(step);
        let first;
        // Server messages are text, never markup.
        for(const [key,message] of Object.entries(result.fields||{})){
          const field=byId('co-'+key);
          if(field&&byId('error-'+key)){
            field.setAttribute('aria-invalid','true');byId('error-'+key).textContent=message;
            first ||= field;
          }
        }
        first?.focus();
      }
      return;
    }
    issue=result?.status==='processing'?'Заказ обрабатывается. Проверьте статус чуть позже.':
      'Не удалось подтвердить отправку. Проверьте статус заказа';
    if(orderDialog.open)showStep(checkoutStep);
  }
  function callLink() {
    const call=node('a','fc-text-link fc-call','Позвонить');
    call.href=phone;
    return call;
  }
  function totalsPanel() {
    const el=node('aside','fc-totals');
    const panel=node('div','fc-bill');
    panel.append(node('h3','','Ваш заказ'));
    if (checkoutStep<2) panel.append(shippingPanel());
    else {
      const payment=node('p','fc-hint',shippingHint()); payment.id='order-payment';
      panel.append(node('strong','',pickup?'Самовывоз':zones[zone].label),payment);
    }
    const goods=node('div','fc-bill-line'),fee=node('div','fc-bill-line');
    const sum=node('strong',''); sum.id='goods-sum';
    const label=node('span','');label.id='fee-label';
    const estimate=node('strong',''); estimate.id='order-fee';
    goods.append(node('span','',orderSummary().title),sum);
    fee.append(label,estimate);
    panel.append(goods,fee,node('p','fc-hint fc-note','Точный вес, стоимость и время получения согласуем по телефону.'));
    if (!checkoutStep) panel.append(callLink());
    el.append(panel);
    return el;
  }
  function cartFooter() {
    const footer=node('div','fc-cart-footer');
    const summary=node('div','fc-estimate');
    summary.setAttribute('aria-live','polite');
    const label=node('span','');label.id='due-label';
    const amount=node('strong','');amount.id='order-estimate';
    summary.append(label,amount);
    const labelText=!online?'Продолжить покупки':sending?'Отправляем…':
      recovery?'Проверить статус заказа':['Оформить заказ','Проверить заказ','Отправить заказ'][checkoutStep];
    const next=button('fc-primary-action',labelText,()=>{
      if(!online)orderDialog.close();
      else if(recovery||checkoutStep===2)submitOrder();
      else goToStep(checkoutStep+1);
    });
    next.disabled=sending;
    if(!online)footer.append(node('p','fc-demo','Это демоверсия. Отправка заказа на сайте пока недоступна'));
    const error=node('p','fc-error');error.id='cart-error';error.setAttribute('role','alert');
    footer.append(error,summary,next);
    return footer;
  }
  function renderOrder() {
    if(receipt){
      const title=heading('Заказ принят','order-title','order-title');
      const top=node('header','fc-cart-header');top.append(title);
      const body=node('div','fc-cart-scroll only-main');
      const panel=node('div','fc-empty');
      panel.append(node('strong','','Номер заказа · '+receipt),button('fc-primary-action','Продолжить покупки',()=>orderDialog.close()));
      body.append(panel);orderContent.replaceChildren(top,body);
      return title;
    }
    if (!order.size && !oldItems.size && pickup) setPickup(false);
    if (!order.size) { checkoutStep=0; draft={}; }
    const title=heading(['Корзина','Получение заказа','Проверка заказа'][checkoutStep],'order-title','order-title');
    const top=node('header','fc-cart-header');
    if (checkoutStep) {
      const back=button('fc-back','',()=>goToStep(checkoutStep-1));
      back.setAttribute('aria-label','Назад');top.append(back);
    }
    top.append(title);
    const steps=node('ol','fc-progress');
    steps.setAttribute('aria-label','Этапы оформления');
    if (online&&order.size) {
      ['Корзина','Получение','Проверка'].forEach((text,i)=>{
        const li=node('li',i<=checkoutStep?'done':'');
        li.append(node('span','',String(i+1)),text);
        if (i===checkoutStep) li.setAttribute('aria-current','step');
        steps.append(li);
      });
    }
    orderContent.replaceChildren(top,steps);
    const body=node('div','fc-cart-scroll');
    const main=node('div','fc-cart-main');
    if (checkoutStep===0) {
      for (const [id,raw] of oldItems) {
        const product = skuFor(id), warn = node('div','cart-review');
        const before = typeof raw === 'number' && raw > 0 && product.unit ? decimal.format(raw)+' '+product.unit+'. ' : '';
        const reason = product.available ? 'Проверьте количество. В сумму пока не входит. ' : 'Временно нет. В сумму не входит. ';
        warn.append(productLink('',product,product.title),' · '+before+reason);
        if (!product.available) {
          const alternatives=productLink('fc-text-link',product,'Выбрать замену');
          alternatives.hash='similar';
          warn.append(alternatives,' ');
        }
        warn.append(
          button('fc-text-link','Убрать',()=>{setOrderQuantity(id,0);renderOrder();}));
        main.append(warn);
      }
      if (order.size) {
        const list=node('ul','fc-lines');
        for (const [key,qty] of order) list.append(orderRow(key,qty));
        main.append(list);
        if(online)main.append(button('fc-text-link fc-continue','+ Продолжить покупки',()=>orderDialog.close()));
      } else {
        const empty=node('div','fc-empty');
        const image=node('img','');image.src=new URL('assets/optimized/crayfish-cutout.webp',siteRoot); image.alt='';
        const catalogLink=node('a','fc-primary-action','Выбрать продукты');catalogLink.href=new URL('catalog.html',siteRoot);
        empty.append(image,node('h3','',oldItems.size?'Проверьте список':'Корзина пока пуста'),
          node('p','fc-hint','Выберите размер раков или добавьте рыбу и морепродукты из каталога.'),catalogLink);
        main.append(empty);
      }
    } else {
      main.append(checkoutStep===1?checkoutFields():reviewPanel());
    }
    body.append(main);
    if (order.size) {
      const summary=totalsPanel();
      if (checkoutStep===1) main.querySelector('.fc-fields .fc-method-title').after(summary.querySelector('.fc-receive'));
      body.append(summary);
    } else body.classList.add('only-main');
    orderContent.append(body);
    if(order.size||recovery)orderContent.append(cartFooter());
    if(order.size)refreshShipping();
    if(recovery){
      body.inert=true;
      const back=top.querySelector('.fc-back');if(back)back.disabled=true;
      orderContent.querySelector('.fc-cart-footer').setAttribute('role','status');
    }
    if(byId('cart-error'))byId('cart-error').textContent=issue||(recovery&&!sending?'Проверьте статус предыдущего заказа.':'');
    return title;
  }
  function openOrder(opener) {
    checkoutStep = 0;
    if(!orderDialog.open){
      if(leaving)return;
      returnY=scrollY;
      orderOpener=opener;
      pushStep(0);
    }
    if (catalogState === 'ready') {
      showDialog(orderDialog, renderOrder());
      return;
    }
    const title = heading('Корзина','order-title','order-title');
    const header = node('header','fc-cart-header');
    header.append(title);
    const body = node('div','fc-cart-scroll only-main');
    const panel = node('div','fc-empty');
    panel.setAttribute('role','status');
    if (catalogState === 'failed') {
      panel.append(node('p','','Не удалось загрузить цены и проверить корзину.'),
        button('fc-primary-action','Повторить загрузку',loadFishCatalog));
    } else panel.append(node('p','','Загружаем цены и проверяем корзину…'));
    body.append(panel);
    orderContent.replaceChildren(header,body);
    showDialog(orderDialog,title);
  }

  function focusOpener(opener, fallback) {
    const target = opener?.isConnected && opener.getClientRects().length ? opener : fallback;
    target?.focus({ preventScroll: true });
  }

  function wireCatalogInteractions() {
    search.form.addEventListener('submit', event => {
      event.preventDefault();
      submittedQuery=search.value.trim();
      if(features.suggestions&&search.form.dataset.example){
        delete search.form.dataset.example;
        if(defaultGroup||collection){
          const url=new URL('catalog.html',siteRoot);
          url.searchParams.set('q',submittedQuery);url.hash='catalog';
          location.assign(url);return;
        }
        group=preparation=quick=categoryId=mealFilter=fishLimit=measure=budgetLow=budgetHigh='';
        onlySaved=showUnavailable=false;buildTypes();
      }
      search.value=submittedQuery;
      updateFilters();
      search.blur();
    });
    wireFacets();wireMenu();
    sort.addEventListener('change',updateFilters);

    reset.addEventListener('click', () => {
      group = defaultGroup;
      preparation = defaultPreparation;
      quick=budgetLow=budgetHigh=measure=mealFilter=fishLimit='';onlySaved=false;
      search.value = '';
      categoryId='';submittedQuery=null;buildTypes();
      sort.value = 'default';
      showUnavailable = false;
      updateFilters();
      search.focus({ preventScroll: true });
    });
    more.addEventListener('click', () => {
      shown += pageSize;
      render(true);
    });
    grid.addEventListener('click', rememberCatalogPosition);
    window.addEventListener('popstate',event=>{
      if(handledPop===event||orderDialog.open||owns(event.state?.fcCart)||leaving)return;
      readFilters();
      buildTypes();
      shown = pageSize;
      render();
    });
  }

  function syncOrder() {
    if (catalogState !== 'ready') return;
    order = readOrder();
    updateOrderMarkers();
    document.dispatchEvent(new Event('fishcity:orderchange'));
    if (!orderDialog.open) return;
    checkoutStep = 0;
    const active = document.activeElement;
    const rowId = active.closest('[data-order-id]')?.dataset.orderId;
    const focusedQuantity = active.matches('.order-quantity-input');
    const title = renderOrder();
    if (rowId && focusedQuantity) {
      const row = Array.from(orderContent.querySelectorAll('[data-order-id]'))
        .find(element => element.dataset.orderId === rowId);
      focusOpener(row?.querySelector('.order-quantity-input'), title);
    } else if (!active.isConnected) {
      title.focus({ preventScroll: true });
    }
  }

  function wireOrderInteractions() {
    for (const link of orderLinks) {
      link.addEventListener('click', event => {
        event.preventDefault();
        openOrder(event.currentTarget);
      });
      link.hidden = false;
    }
    if(orderLinks.length) updateFloatingCart=addFloatingCart(orderLinks[0]);
    const viewport=window.visualViewport;
    function fitCart(){
      if(!viewport||!orderDialog.open)return;
      const keyboard=viewport.scale===1&&viewport.height<innerHeight-60;
      orderDialog.classList.toggle('fc-keyboard',keyboard);
      if(keyboard){
        orderDialog.style.setProperty('--available',viewport.height+'px');
        orderDialog.style.setProperty('--top',viewport.offsetTop+'px');
        document.activeElement.closest('.fc-entry')?.scrollIntoView({block:'nearest'});
      }
    }
    viewport?.addEventListener('resize',fitCart);
    viewport?.addEventListener('scroll',fitCart);
    window.addEventListener('popstate',onCartHistory);
    orderDialog.addEventListener('close',()=>{
      if(orderDialog.open)return;
      checkoutStep=0;
      orderContent.replaceChildren();
      if(receipt){receipt='';orderOpener=orderLinks[0]}
      if(!closedByPop&&owns(entry())){
        leaving=true;history.go(-entry().depth);
      }
      closedByPop=false;
      restorePage();
      orderDialog.classList.remove('fc-keyboard');
    });
    window.addEventListener('pagehide',()=>{
      if(orderDialog.open){closedByPop=true;orderDialog.close()}
    });
    window.addEventListener('storage', event => {
      if (event.key === zoneKey || event.key === pickupKey || event.key === null) {
        if (orderDialog.open) return; // Keep the destination used by the open form.
        reviewStamp='';
        pickup=savedPickup();
        chooseZone(savedZone(), false);
      }
      if (event.key === orderKey || event.key === null) syncOrder();
    });
    window.addEventListener('pageshow', event => {
      if (event.persisted) { pickup=savedPickup(); chooseZone(savedZone(),false); syncOrder(); }
    });
  }

  let catalogRequest;
  let catalogState;
  function setCatalogState(state) {
    catalogState = state;
    const failed = state === 'failed';
    if (offerButton) {
      updateOffer();
      if (failed) byId('consult-cart-note').textContent='Не удалось проверить цены. Обновите страницу или позвоните нам.';
    }
    if (status) status.textContent = failed ? 'Каталог не загрузился.' : 'Загружаем каталог…';
    if (catalog && failed) {
      grid.replaceChildren(button('market-primary','Повторить загрузку',loadFishCatalog));
    } else if (catalog && state === 'loading' && grid.querySelector('button.market-primary')) {
      grid.replaceChildren();
    }
    if (productPage) {
      byId('purchase-error').hidden = !failed;
      const action = byId('add-text');
      if (action && state !== 'ready') action.textContent = failed ? 'Каталог недоступен' : 'Загружаем…';
    }
    if (orderDialog?.open) openOrder(orderOpener);
  }

  // All page widgets share one request, including retries after a network failure.
  function loadFishCatalog() {
    if (catalogRequest) return catalogRequest;
    setCatalogState('loading');
    catalogRequest = fetchCatalog();
    catalogRequest.then(start, () => {
      catalogRequest = null;
      setCatalogState('failed');
    });
    return catalogRequest;
  }

  async function fetchCatalog() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(new URL('catalog-data.json?v=4724e7dac3c0', siteRoot), {signal:controller.signal});
      if (!response.ok) throw new Error('Catalog HTTP ' + response.status);
      const data = await response.json();
      if (!Array.isArray(data.categories) || !Array.isArray(data.products) || !data.products.length) throw new Error('Invalid catalog');
      categories = new Map(data.categories.map(entry => [entry.id, entry]));
      groups = new Set(data.categories.map(entry => entry.group));
      products = new Map(data.products.filter(product => categories.has(product.category)).map(product => {
        const entry = categories.get(product.category);
        const format = normalized(product.format);
        const productPreparation = entry.group === 'crayfish' ? { 'живые': 'live', 'вареные': 'boiled' }[format] || '' : '';
        const item={...product,preparation:productPreparation,fish:fishRange(product)};
        if(catalog)item.searchIndex=fishCitySearch.index(item,listing(item),entry.group);
        return [item.id,item];
      }));
      if(catalog){
        catalogItems=Array.from(products.values()).filter(p=>inCollection(p.id));
        findProducts=fishCitySearch.compile(catalogItems);
      }
      if (!products.size || productPage && !productFor(productPage.dataset.productPurchase)) throw new Error('Missing products');
      return data;
    } finally {
      clearTimeout(timeout);
    }
  }

  // The optional signed-in provider returns confirmed purchases, newest first.
  // Never infer an order from cart edits, local storage, views or favourites.
  function wirePrevious(){
    const popular=byId('product-grid');
    if(!features.previousOrders||!popular)return;
    let revision=0;
    const tabs=node('div','category-links fc-repeat-tabs');
    tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Подборки продуктов');
    const again=node('div','product-grid fc-repeat');
    const primary=button('','Популярные продукты',()=>choose(false));
    const repeat=button('','Покупали раньше',()=>choose(true));
    tabs.append(primary,repeat);popular.before(tabs);popular.after(again);
    function choose(open){
      popular.hidden=open;again.hidden=!open;
      primary.setAttribute('aria-pressed',String(!open));
      repeat.setAttribute('aria-pressed',String(open));
    }
    function clear(){
      revision++;
      choose(false);tabs.hidden=true;again.replaceChildren();
    }
    function row(line){
      const p=productFor(line.productId);
      if(!p)return null;
      const item=node('article','product'), key=variantKey(p.id,line.roe);
      const validVariant=roeOptions.has(p.id)?roeOptions.get(p.id).includes(line.roe):!line.roe;
      const qty=readQuantity(line.quantity,countUnit(p))||stepFor(p);
      const opts={[isWeighedCrayfish(p)?'weight':'qty']:qty};
      if(validVariant&&line.roe)opts.roe=line.roe;
      const photo=productLink('product-photo',p,'',opts);
      photo.append(imageFor(p,'',true));photo.setAttribute('aria-label',p.title);
      item.append(photo,node('h3','',[p.title,variantLabel(key)].filter(Boolean).join(' · ')));
      if(!p.available||p.price===null){
        const link=node('a','text-link','Перейти в раздел');
        link.href=categoryUrl(categories.get(p.category).group);
        item.append(node('p','','Временно нет'),link);
      }else if(!validVariant){
        item.append(productLink('text-link',p,'Выбрать другой вариант'));
      }else{
        const price=node('p','product-price');
        const input=node('input','');input.type='text';input.inputMode=countUnit(p)==='кг'?'decimal':'numeric';
        input.value=decimal.format(order.get(key)||qty);input.setAttribute('aria-label',p.title+' · '+countUnit(p));
        const action=button('button navy','',()=>{
          const amount=readQuantity(input.value,countUnit(p));
          if(!amount)return;
          if(order.get(key)===amount)openOrder(action);
          else setOrderQuantity(key,amount);
        });
        const status=node('small','');status.setAttribute('aria-live','polite');
        const update=()=>{
          const amount=readQuantity(input.value,countUnit(p)),inCart=order.get(key);
          action.disabled=!amount;
          price.textContent=amount?decimal.format(amount)+' '+countUnit(p)+' · '+lineAmount(p,amount):'';
          status.textContent=!amount?invalidQuantity(countUnit(p)):inCart?'В корзине '+decimal.format(inCart)+' '+countUnit(p):'';
          action.textContent=inCart===amount?'В корзине':inCart?'Обновить':'В корзину';
        };
        input.oninput=update;update();item.append(price,input,status,action);
      }
      return item;
    }
    async function refresh(){
      clear();
      const version=revision,provider=window.fishCityCustomer;
      if(!provider?.confirmedItems||!navigator.onLine)return;
      try{
        const items=await provider.confirmedItems();
        if(revision!==version||provider!==window.fishCityCustomer||!Array.isArray(items))return;
        const seen=new Set();
        for(const line of items){
          if(line?.status!=='confirmed')continue;
          const key=variantKey(line.productId,line.roe);
          if(seen.has(key))continue;
          seen.add(key);
          const card=row(line);if(card)again.append(card);
          if(again.childElementCount===4)break;
        }
        tabs.hidden=!again.childElementCount;
      }catch{if(version===revision)clear()}
    }
    document.addEventListener('fishcity:orderchange',()=>again.querySelectorAll('input').forEach(input=>input.oninput()));
    window.addEventListener('fishcity:customerchange',refresh);
    window.addEventListener('offline',clear);
    window.addEventListener('online',refresh);
    window.addEventListener('pagehide',clear);
    window.addEventListener('pageshow',event=>{if(event.persisted)refresh()});
    refresh();
  }

  function start(data) {
    if (catalog) {
      readFilters();
      const url = new URL(location.href);
      const legacyProduct = productFor(url.searchParams.get('product'));
      if (legacyProduct && inCollection(legacyProduct.id)) {
        location.replace(productUrl(legacyProduct.id, cardContext()));
        return;
      }
      if (url.searchParams.has('product')) {
        url.searchParams.delete('product');
        history.replaceState(history.state, '', url);
      }
    }
    if (hasOrder) {
      order = readOrder();
      updateOrderMarkers();
      wirePrevious();
      if (offerButton) {
        document.addEventListener('fishcity:offerchange',updateOffer);
        const reflectDestination = () => document.dispatchEvent(new CustomEvent('fishcity:destination',{detail:zone}));
        document.addEventListener('fishcity:zonechange',reflectDestination);
        reflectDestination();
        offerButton.addEventListener('click', () => {
          const offer = selectedOffer();
          if (!offer) return;
          const {id,quantity,destination,conflict} = offer;
          if (!order.has(id)) setOrderQuantity(id,quantity);
          if (!pickup) chooseZone(destination);
          openOrder(offerButton);
          if (!pickup && !conflict && !oldItems.size && order.size===1) goToStep(1);
        });
      }
      document.addEventListener('fishcity:pick', updateOrderMarkers);
      document.addEventListener('click', event => {
        const fast = event.target.closest('[data-fast-buy]');
        if (fast) {
          const id = fast.dataset.fastBuy;
          const product = productFor(id);
          if (!product?.available || !inCollection(id)) return;
          const count = readQuantity(fast.dataset.count, countUnit(product));
          if (count === null) return;
          if (order.has(id)) openOrder(fast);
          else setOrderQuantity(id, count);
          return;
        }
        const control = event.target.closest('[data-add-item]');
        if (!control) return;
        const product = productFor(control.dataset.addItem);
        const quantity = product && readQuantity(control.dataset.addQuantity || '1', countUnit(product));
        if (!product?.available || quantity === null) return;
        if (order.get(product.id) === quantity) openOrder(control);
        else { setOrderQuantity(product.id, quantity); control.textContent = 'В корзине · Открыть'; }
      });
    }
    setCatalogState('ready');
    document.dispatchEvent(new CustomEvent('fishcity:catalog', {detail:data}));
    if (productPage) updateProductPage();
    else applyWeightSelection();
    wireRecent();
    if (!catalog) return;
    readFavorites();
    window.addEventListener('pageshow',event=>{if(event.persisted){readFavorites();render()}});
    const previousPosition = catalogPosition();
    for(const id of previousPosition?.variants||[]){
      if(products.has(id)&&inCollection(id))selections.set(listing(productFor(id)).family,id);
    }
    const variant = previousPosition?.product || (collection && new URL(location.href).searchParams.get('variant'));
    if(products.has(variant)&&inCollection(variant))selections.set(listing(productFor(variant)).family,variant);
    if (previousPosition) shown = previousPosition.shown;
    wireCatalogInteractions();
    render();
    const controls = byId('catalog-controls');
    if (controls) {
      controls.hidden = false;
      controls.querySelectorAll('[inert]').forEach(el => el.inert = false);
    }
    activeFilters();
    if (previousPosition) restoreCatalogPosition(previousPosition);
    else if (sizesPage && selectedWeight) requestAnimationFrame(() => catalog.scrollIntoView({behavior:'instant'}));
  }

  if (!catalog && !productPage) {
    if (redirectLegacyCatalog()) return;
    window.addEventListener('hashchange', redirectLegacyCatalog);
  }
  if (catalog && canonicalSection(new URL(location.href).searchParams)) return;
  if (hasOrder) wireOrderInteractions();
  if (productPage) byId('purchase-retry').onclick = loadFishCatalog;
  window.loadFishCatalog = loadFishCatalog;
  if (catalog || hasOrder) loadFishCatalog();
})();
