(() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const siteRoot = new URL('.', document.currentScript.src);
  const catalog = byId('catalog-grid') ? byId('catalog') : null;
  const productPage = document.querySelector('.product-view');
  const catalogTitle = byId('catalog-title');
  const search = byId('catalog-search');
  const sort = byId('catalog-sort');
  const category = byId('catalog-category');
  const unavailable = byId('show-unavailable');
  const status = byId('catalog-status');
  const grid = byId('catalog-grid');
  const more = byId('catalog-more');
  const reset = byId('catalog-reset');
  const orderDialog = byId('order-dialog');
  const orderContent = byId('order-content');
  const orderCount = byId('order-count');
  const hasOrder = Boolean(orderDialog && orderContent && orderCount);
  const groupLinks = Array.from(document.querySelectorAll('[data-group]'));
  const orderLinks = Array.from(document.querySelectorAll('.order-open'));
  const pageSize = 16;
  const firstProducts = ['p7', 'p35', 'p122', 'p78', 'p101', 'p129', 'p52', 'p142'];
  const maxQuantity = 999;
  const orderKey = 'fish-city-shop-order-v1';
  const selectedWeight = readQuantity(new URL(location.href).searchParams.get('weight') || '', 'кг');
  const currency = new Intl.NumberFormat('ru-BY', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  const decimal = new Intl.NumberFormat('ru-BY', { maximumFractionDigits: 3 });
  const alphabet = new Intl.Collator('ru', { sensitivity: 'base', numeric: true });
  const originals = {"p6": "home/p6", "p35": "home/p35", "p78": "home/p78", "p122": "home/p122", "p129": "home/p129", "p146": "home/p146", "p18": "products/u2", "p19": "products/u2", "p20": "products/u2", "p21": "products/u4", "p22": "products/u4", "p23": "products/u4", "p29": "products/u9", "p30": "products/u9", "p31": "products/u9", "p32": "products/u11", "p33": "products/u11", "p34": "products/u11", "p36": "home/p35", "p37": "home/p35", "p148": "products/u14", "p149": "products/u14"};
  const routes = { fish: 'ryba', shrimp: 'krevetki', seafood: 'moreprodukty', roe: 'ikra', gifts: 'podarochnye-nabory', crayfish: 'raki' };
  const sizesPage = Boolean(catalog?.dataset.catalogPreparation);
  const defaultGroup = catalog?.dataset.catalogGroup || '';
  const defaultPreparation = catalog?.dataset.catalogPreparation || '';
  const zoneKey = 'fish-city-shop-zone';
  const zones = {
    minsk: { label: 'Минск в пределах МКАД', fee: 15, payment: 'При получении наличными или картой', copy: 'Курьером в пределах МКАД. Время согласуем при заказе. Оплата при получении наличными или картой.' },
    belarus: { label: 'Другой город Беларуси', fee: 20, payment: 'Полная предоплата до отправки', copy: 'Отправляем маршрутным транспортом после полной оплаты. Дату и стоимость согласуем по адресу.' }
  };
  let pickup = false;
  let zone = savedZone();
  function savedZone() {
    try { return localStorage.getItem(zoneKey) === 'belarus' ? 'belarus' : 'minsk'; }
    catch { return 'minsk'; }
  }
  function chooseZone(id, persist = true) {
    if (persist) pickup = false;
    zone = id === 'belarus' ? id : 'minsk';
    if (persist) {
      try { localStorage.setItem(zoneKey, zone); } catch {}
    }
    const current = zones[zone];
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
  const sortOptions = ['default', 'name', 'price-asc', 'price-desc'];
  const filterKeys = ['group', 'category', 'preparation', 'q', 'sort', 'unavailable'];
  const preparationWords = {
    live: 'живой живая живое живые живых живого живую живым живыми',
    boiled: 'вареный вареная вареное вареные вареных вареного вареную вареным вареными'
  };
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
    if (!catalogKeys.some(key => current.searchParams.has(key))) return false;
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

  // Canonical forms are shared by the catalogue and query. Keep quantities as exact tokens.
  function tokens(value) {
    const words = normalized(String(value).toLowerCase()
      .replace(/(\d+(?:[.,]\d+)?)\s*(кг|грамм(?:а|ов)?|гр|г)(?![а-яё])/gu,
        (_, weight, unit) => ' ' + Math.round(Number(weight.replace(',', '.')) * (unit === 'кг' ? 1000 : 1)) + 'г '));
    return words.split(' ').filter(Boolean).map(word => word
      .replace(/^икр(?:а|у|е|ы|ой|ою)$/u, 'икра')
      .replace(/^форел(?:ь|и|ью|ей|ям|ях|ями)$/u, 'форель')
      .replace(/^кревет(?:ка|ку|ке|кой|ки|ок|кам|ками|ках)$/u, 'креветка')
      .replace(/^(рак|краб|осетр|лосос|судак|гребешок|мид)(?:а|у|ов|и|ом|ам|ами|ах|ь|я|ю|ей|ии|ий|ия)?$/u, '$1')
      .replace(/^(мелк|средн|крупн|отборн|королевск|красн|черн|тигров|северн|варен|жив|очищенн|замороженн|охлажденн|аргентинск|лососев|камчатск|радужн)(?:ый|ая|ые|ое|ой|ий|яя|ие|ее|их|ым|ых|ого|ую|юю|ими|ыми|его)$/u, '$1'));
  }
  function searchable(product, words) {
    return words.every(word => product.searchIndex.some(token =>
      token === word || (word.length >= 3 && !/^\d/.test(word) && word !== 'рак' && token.startsWith(word))));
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
    if (!defaultGroup) return false;
    const wanted = params.get('group') || defaultGroup;
    const prep = wanted === 'crayfish' ? params.get('preparation') || defaultPreparation : '';
    if (wanted === defaultGroup && prep === defaultPreparation) return false;
    const next = categoryUrl(wanted, ['boiled','live'].includes(prep) ? prep : '');
    if (next.pathname === location.pathname) return false;
    for (const key of ['category','q','sort','unavailable','product']) {
      if (params.has(key)) next.searchParams.set(key, params.get(key));
    }
    next.hash = location.hash;
    location.replace(next);
    return true;
  }

  function fishRange(product) {
    if (!['zhivaya-ryba','ohlazhdennaya-ryba','zamorozhennaya-ryba'].includes(product.category) || product.unit !== 'кг') return null;
    const match = (product.format || product.title).match(/(\d+(?:[.,]\d+)?)\s*(?:[-–]\s*(\d+(?:[.,]\d+)?)|\+)\s*(кг|г)/i);
    if (!match) return null;
    const kg = raw => Number(raw.replace(',', '.')) / (match[3] === 'г' ? 1000 : 1);
    return [kg(match[1]), match[2] ? kg(match[2]) : null];
  }
  function countUnit(product) { return product.fish ? 'шт.' : product.unit || 'шт.'; }
  function stepFor(product) { return countUnit(product) === 'кг' ? 0.5 : 1; }
  function invalidQuantity(unit) { return unit === 'кг' ? 'Введите от 0,5 до 999 кг с шагом 0,5 кг.' : 'Введите целое число от 1 до 999.'; }
  function sizeOf(product) {
    const match = product.title.match(/(\d+)(?:-(\d+)|\+)/);
    const count = product.details.match(/~(\d+)/);
    return { weight: match ? match[1] + (match[2] ? '–' + match[2] : '+') + ' г' : product.title,
      count: count ? '≈ ' + count[1] + ' шт./кг' : '', name: product.title.split(' ')[1] };
  }
  function portion(product, qty) {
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
  const boxContents = {
    p144: ['20 варёных раков S', '100 г икры на выбор', '2 бутылки напитка', 'Топпер'],
    p145: ['20 варёных раков S','Краб-стригун','Камчатский краб M','2 бутылки напитка'],
    p146: ['22 варёных рака S','Деревянная коробка в форме сердца'],
    p147: ['Бутылка напитка','Орехи','Колбаски','Бокс на 7 отделений'],
    p148: ['0,5 кг варёных раков S','2 бутылки напитка','Деревянный бокс'],
    p149: ['1 кг варёных раков S','2 бутылки напитка','Деревянный бокс'],
    p150: ['2 краба-стригуна','Бутылка напитка','Деревянная коробка в форме звезды'],
    p151: ['10 раков S','Орехи','Бутылка напитка','Бокс в форме звезды'],
    p152: ['7 варёных раков S','Краб-стригун'],
    p153: ['15 варёных раков S','Краб-стригун'],
    p154: ['2 банки красной икры по 100 г','Ложка'],
    p155: ['15 варёных раков S','100 г икры на выбор'],
    p156: ['3 банки красной икры по 100 г'],
    p157: ['Банка деликатеса','Орехи'],
    p158: ['15 варёных раков S'], p159: ['20 варёных раков S']
  };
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
  function productFacts(product) {
    const facts = node('div','fc-facts');
    if (boxContents[product.id]) {
      facts.append(node('strong','','В наборе'));
      const list = node('ul','');
      for (const item of boxContents[product.id]) list.append(node('li','',item));
      facts.append(list);
      if (boxContents[product.id].some(item => item.includes('напитка'))) facts.append(node('p','','Название и объём напитка уточним при подтверждении.'));
    }
    if (product.preparation === 'boiled') {
      facts.append(node('strong','','С укропом и сушёным апельсином'), node('p','','Варим с солью, лавровым листом и перцем. Температуру при доставке и то, входит ли бульон в вес, уточните при заказе.'));
    }
    return facts;
  }
  function sizeLinks(product, input) {
    const list = node('nav','size-picker');
    list.setAttribute('aria-label','Вес одного рака');
    for (const entry of products.values()) {
      if (!entry.available || entry.preparation !== product.preparation || !isWeighedCrayfish(entry)) continue;
      const size = sizeOf(entry);
      const link = productLink('', entry, size.weight);
      link.setAttribute('aria-label', size.weight + ', ' + priceLabel(entry));
      if (entry.id === product.id) link.setAttribute('aria-current','page');
      list.append(link);
    }
    function preserveWeight() {
      for (const a of list.children) {
        const url = new URL(a.href);
        const qty = readQuantity(input.value,'кг');
        if (qty) url.searchParams.set('weight', qty);
        else url.searchParams.delete('weight');
        a.href = url.href;
      }
    }
    input.addEventListener('input', preserveWeight);
    document.addEventListener('fishcity:orderchange', preserveWeight);
    preserveWeight();
    return list;
  }

  function productName(product) {
    return [product.title, product.format].filter(Boolean).join(' — ');
  }

  function productUrl(id, context) {
    const url = new URL('products/' + id + '.html', siteRoot);
    if (context) url.search = new URLSearchParams(Object.entries(context).filter(([, value]) => value));
    if (selectedWeight && isWeighedCrayfish(productFor(id))) url.searchParams.set('weight', selectedWeight);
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
      if (product.unit) label.append(node('span', '', ' / ' + product.unit));
    }
    return label;
  }

  function imageFor(product, className, lazy) {
    if (!product.image) return node('span', 'product-placeholder', 'Фото отсутствует');
    const image = node('img', className);
    image.src = new URL(product.image, siteRoot).href;
    if (product.imageWidth <= 240) image.classList.add('small-source');
    image.alt = '';
    image.decoding = 'async';
    if (lazy) image.loading = 'lazy';
    if (product.imageWidth) image.width = product.imageWidth;
    if (product.imageHeight) image.height = product.imageHeight;
    return image;
  }

  function isWeighedCrayfish(product) {
    return product?.unit === 'кг' && categories.get(product.category)?.group === 'crayfish';
  }

  function calculatedQuantity(product) {
    return selectedWeight && isWeighedCrayfish(product) ? selectedWeight : null;
  }


  function applyWeightSelection() {
    if (!selectedWeight) return;
    const page = location.pathname.split('/').pop().replace(/\.html$/, '');
    const crayfishPage = ['raki', 'varenye-raki', 'zhivye-raki'].includes(page);
    const selectedProduct = productPage && productFor(productPage.querySelector('[data-product-purchase]')?.dataset.productPurchase);
    if (!crayfishPage && !catalog && !isWeighedCrayfish(selectedProduct)) return;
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
    if (!fromCalculator) note.append(clear);
    const anchor = catalog?.querySelector('.catalog-heading') || productPage?.querySelector('.product-view-purchase') || document.querySelector('.landing-breadcrumbs');
    if (productPage) return;
    anchor.after(note);
  }

  function productOrderControls(product) {
    const controls = node('div', 'product-order');
    if (roeOptions.has(product.id)) {
      controls.append(productLink('button product-add choose-roe',product,'Выбрать икру',currentFilters()));
      return controls;
    }
    controls.dataset.cardOrderProduct = product.id;
    const start = calculatedQuantity(product) || 1;
    const label = sizesPage ? 'В корзину' : 'Добавить в корзину';
    const add = button('button product-add', label, () => setOrderQuantity(product.id, start));
    add.setAttribute('aria-label', 'Добавить в корзину ' + productName(product));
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
    if (sizesPage) controls.prepend(node('span','size-total'));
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
    const portions = controls.closest('.size-card')?.querySelector('.product-meta');
    if (portions) portions.textContent = portion(product,target) + ' в ' + decimal.format(target) + ' кг';
    const total = controls.querySelector('.size-total');
    if (total) {
      total.textContent = lineAmount(product, target);
      total.hidden = !quantity && !calculatedQuantity(product);
      add.textContent = 'В корзину · ' + decimal.format(target) + ' кг';
    }
    if (!sizesPage && calculatedQuantity(product)) add.textContent = 'Добавить ' + decimal.format(target) + ' кг';
    add.setAttribute('aria-label', 'Добавить в корзину ' + productName(product) + ', ' + decimal.format(target) + ' ' + countUnit(product) + ', ' + lineAmount(product,target));
    add.hidden = quantity > 0;
    stepper.hidden = quantity === 0;
    increase.disabled = quantity >= maxQuantity;
    if (value.textContent !== formatted) value.textContent = formatted;
    if (active === add && add.hidden) focusOpener(increase.disabled ? decrease : increase);
    if (stepper.hidden && stepper.contains(active)) focusOpener(add);
    if (active === increase && increase.disabled) focusOpener(decrease);
  }

  function stepOrderQuantity(id, step) {
    const quantity = (order.get(id) || 0) + step * stepFor(productFor(id));
    setOrderQuantity(id, Math.max(0, Math.min(maxQuantity, quantity)));
  }

  function productCard(product) {
    const card = node('article', 'product-card');
    card.dataset.productId = product.id;
    const filters = currentFilters();
    if (defaultGroup) filters.section = groupPage(defaultGroup,defaultPreparation);
    const link = productLink('product-link', product, product.title, filters);
    link.setAttribute('aria-label', productName(product));
    const photo = productLink('product-media', product, '', filters);
    photo.tabIndex = -1;
    photo.setAttribute('aria-label', 'Подробнее: ' + productName(product));
    photo.append(imageFor(product, 'product-image', true));

    const copy = node('div', 'product-copy');
    const title = node('h3', 'product-title');
    title.append(link);
    copy.append(title);
    if (sizesPage && isWeighedCrayfish(product)) {
      const size = sizeOf(product);
      link.textContent = size.weight;
      copy.append(node('p','product-meta', portion(product,order.get(product.id) || calculatedQuantity(product) || 1) + ' в ' + decimal.format(order.get(product.id) || calculatedQuantity(product) || 1) + ' кг'));
      card.classList.add('size-card');
    } else if (product.fish) {
      copy.append(node('p','product-meta', 'За 1 рыбу · ' + lineAmount(product, 1)));
    } else if (product.format) copy.append(node('p', 'product-meta', product.format));
    if (!product.available) copy.append(node('p', 'product-stock', 'Недоступно'));
    const bottom = node('div', 'product-bottom');
    if (product.available) {
      const price = priceNode(product, 'product-price');
      if (sizesPage) copy.append(price);
      else bottom.append(price);
      bottom.append(productOrderControls(product));
    }
    card.append(photo, copy, bottom);
    return card;
  }

  function refreshCategories(value = category.value) {
    const relevant = Array.from(categories.values()).filter(entry => !group || entry.group === group);
    category.replaceChildren(
      new Option('Все подкатегории', ''),
      ...relevant.map(entry => new Option(entry.title, entry.id))
    );
    category.value = relevant.some(entry => entry.id === value) ? value : '';
  }

  function readFilters() {
    const params = new URL(location.href).searchParams;
    const requestedGroup = params.has('group') ? params.get('group') : catalog.dataset.catalogGroup || '';
    const requestedCategory = params.get('category') || '';
    group = groups.has(requestedGroup) ? requestedGroup : '';
    const requestedPreparation = params.has('preparation') ? params.get('preparation') : requestedGroup === catalog.dataset.catalogGroup ? catalog.dataset.catalogPreparation || '' : '';
    preparation = group === 'crayfish' && Object.hasOwn(preparationWords, requestedPreparation)
      ? requestedPreparation : '';
    refreshCategories(requestedCategory);
    search.value = (params.get('q') || '').slice(0, 120);
    const requestedSort = params.get('sort') || 'default';
    sort.value = sortOptions.includes(requestedSort) && Array.from(sort.options).some(option => option.value === requestedSort)
      ? requestedSort : 'default';
    unavailable.checked = params.get('unavailable') === '1';
  }

  function currentFilters() {
    return {
      group, preparation, category: category.value, q: search.value.trim(),
      sort: sort.value === 'default' ? '' : sort.value,
      unavailable: unavailable.checked ? '1' : ''
    };
  }

  function writeFilters(moveToCatalog = false) {
    const url = new URL(location.href);
    for (const [key, value] of Object.entries(currentFilters())) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (catalog.dataset.catalogGroup && !group) url.searchParams.set('group', 'all');
    if (catalog.dataset.catalogPreparation && group === catalog.dataset.catalogGroup && !preparation) url.searchParams.set('preparation', 'all');
    url.searchParams.delete('product');
    if (moveToCatalog) url.hash = 'catalog';
    if (url.href !== location.href) history.replaceState(history.state, '', url);
    const clearWeight = document.querySelector('[data-weight-reset]');
    if (clearWeight) {
      const cleanUrl = new URL(url);
      cleanUrl.searchParams.delete('weight');
      clearWeight.href = cleanUrl.href;
    }
  }

  function comparePrice(first, second, descending) {
    if (first.price === null) return second.price === null ? 0 : 1;
    if (second.price === null) return -1;
    return descending ? second.price - first.price : first.price - second.price;
  }

  function render(append = false) {

    const words = tokens(search.value);
    matches = Array.from(products.values()).filter(product =>
      (!group || categories.get(product.category).group === group) &&
      (!preparation || product.preparation === preparation) &&
      (!category.value || product.category === category.value) &&
      (unavailable.checked || product.available) &&
      searchable(product, words)
    );
    if (sort.value === 'name') matches.sort((a, b) => alphabet.compare(a.title, b.title));
    if (sort.value === 'price-asc') matches.sort((a, b) => comparePrice(a, b, false));
    if (sort.value === 'price-desc') matches.sort((a, b) => comparePrice(a, b, true));
    if (sort.value === 'default' && !group && !category.value && !words.length) {
      const first = firstProducts.map(productFor).filter(product => matches.includes(product));
      matches = first.concat(matches.filter(product => !first.includes(product)));
    }

    const start = append ? grid.childElementCount : 0;
    const cards = matches.slice(start, shown).map(productCard);
    if (append) grid.append(...cards);
    else grid.replaceChildren(...cards);
    if (!matches.length) {
      status.textContent = 'Ничего не нашли. Попробуйте другой запрос или сбросьте фильтры.';
      if (words.length && group) {
        const anywhere = Array.from(products.values()).filter(p => (p.available || unavailable.checked) && searchable(p,words));
        if (anywhere.length) {
          const anywhereLink = node('a','search-alternative','Весь каталог · найдено ' + anywhere.length);
          const dest = categoryUrl('', '');
          dest.searchParams.set('q',search.value);
          if (unavailable.checked) dest.searchParams.set('unavailable','1');
          anywhereLink.href = dest.href;
          status.append(' ',anywhereLink);
        }
      }
    } else {
      status.textContent = 'Показано ' + Math.min(shown, matches.length) + ' из ' + matches.length;
    }
    if (append && shown >= matches.length && document.activeElement === more && cards.length) {
      cards[0].querySelector('.product-link').focus({ preventScroll: true });
    }
    more.hidden = shown >= matches.length;
    reset.hidden = !(group !== defaultGroup || preparation !== defaultPreparation || category.value || search.value || sort.value !== 'default' || unavailable.checked);
    if (!defaultGroup) {
      const activeGroup = groupLinks.find(link => link.dataset.group === group && (link.dataset.preparation || '') === preparation);
      catalogTitle.textContent = group ? activeGroup?.textContent || 'Раки' : 'Все продукты';
    }
    for (const link of groupLinks) {
      const active = group === link.dataset.group && preparation === (link.dataset.preparation || '');
      if (link.tagName === 'BUTTON') link.setAttribute('aria-pressed', String(active));
      else if (active) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
  }

  function updateFilters(moveToCatalog = false) {
    shown = pageSize;
    writeFilters(moveToCatalog);
    render();
    if (moveToCatalog) {
      if (catalogTitle) {
        catalogTitle.tabIndex = -1;
        catalogTitle.focus({ preventScroll: true });
      }
      catalog.scrollIntoView({ block: 'start' });
    }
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

  function updateProductPage() {
    const returnLink = productPage.parentElement.querySelector('[data-product-catalog]');
    const here = new URL(location.href);
    const back = new URL('catalog.html#catalog', siteRoot);
    for (const key of filterKeys) {
      const value = here.searchParams.get(key);
      if (value) back.searchParams.set(key, key === 'q' ? value.slice(0, 120) : value);
    }
    if (selectedWeight && isWeighedCrayfish(productFor(productPage.querySelector('[data-product-purchase]')?.dataset.productPurchase))) back.searchParams.set('weight', selectedWeight);
    if (here.searchParams.has('section')) {
      const page = here.searchParams.get('section');
      if ([...Object.values(routes),'varenye-raki','zhivye-raki'].includes(page)) back.pathname = new URL(page + '.html',siteRoot).pathname;
    }
    returnLink.href = back.href;

    const purchase = productPage.querySelector('[data-product-purchase]');
    const product = purchase && productFor(purchase.dataset.productPurchase);
    if (hasOrder && product?.available && !purchase.dataset.ready) {
      purchase.dataset.ready = 'true';
      const unit = countUnit(product);
      const label = node('label', 'purchase-quantity-label', product.fish ? 'Количество рыб, шт.' : unit === 'кг' ? 'Вес, кг · шаг 0,5' : 'Количество, ' + unit);
      const input = node('input', 'purchase-quantity');
      input.type = 'text'; input.inputMode = unit === 'кг' ? 'decimal' : 'numeric';
      const types = roeOptions.get(product.id);
      const requested = new URL(location.href).searchParams.get('roe');
      let type = types ? (types.includes(requested) ? requested : types.find(t => order.has(variantKey(product.id, t))) || '') : '';
      const chosenKey = () => variantKey(product.id,type);
      let lastSaved = order.get(chosenKey());
      const pieceCount = node('span','piece-count');
      if (boxContents[product.id] || product.preparation === 'boiled') purchase.before(productFacts(product));
      if (types) {
        const fieldset = node('fieldset','roe-picker');
        fieldset.append(node('legend','','Выберите икру'));
        for (const option of types) {
          const pill = node('label','');
          const radio = node('input','');
          radio.type = 'radio'; radio.name = 'roe'; radio.value = option;
          radio.checked = option === type;
          radio.addEventListener('change', () => {
            const previous = lastSaved;
            type = option;
            lastSaved = order.get(chosenKey());
            if (lastSaved || previous) input.value = decimal.format(lastSaved || 1);
            refresh();
          });
          pill.append(radio,node('span','',roeLabels[option]));
          fieldset.append(pill);
        }
        purchase.before(fieldset);
      }
      input.value = decimal.format(lastSaved || calculatedQuantity(product) || 1);
      input.maxLength = 8; input.id = 'purchase-quantity'; label.htmlFor = input.id;
      const step = stepFor(product);
      const minimum = step;
      const minus = button('purchase-step', '−', () => change(-step));
      const plus = button('purchase-step', '+', () => change(step));
      minus.setAttribute('aria-label', 'Уменьшить количество на ' + decimal.format(step) + ' ' + unit);
      plus.setAttribute('aria-label', 'Увеличить количество на ' + decimal.format(step) + ' ' + unit);
      const stepper = node('div','purchase-stepper'); stepper.append(minus,input,plus);
      function change(delta) {
        const current = readQuantity(input.value, unit) || 1;
        input.value = decimal.format(Math.max(minimum, Math.min(maxQuantity, Math.round((current + delta) * 1000) / 1000)));
        refresh();
      }
      const error = node('p', 'order-error'); error.id = 'purchase-error'; error.setAttribute('aria-live','polite');
      input.setAttribute('aria-describedby', error.id);
      const total = node('p', 'purchase-total'); total.setAttribute('aria-live','polite');
      const add = button('button product-add', '', () => {
        const quantity = readQuantity(input.value, unit);
        if (quantity === null) return;
        if (types && !type) return;
        if (order.get(chosenKey()) === quantity) openOrder(add);
        else {
          setOrderQuantity(chosenKey(), quantity);
          const spice = byId('spice-option');
          if (spice?.checked && productFor('p16')?.available) setOrderQuantity('p16', order.get('p16') || 1);
          refresh();
        }
      });
      const useWeight = button('apply-calculation','', () => {
        input.value = decimal.format(selectedWeight);
        input.dispatchEvent(new Event('input'));
      });
      if (calculatedQuantity(product)) useWeight.textContent = 'Применить ' + decimal.format(selectedWeight) + ' кг по ссылке';
      function refresh() {
        const quantity = readQuantity(input.value, unit);
        useWeight.hidden = !calculatedQuantity(product) || selectedWeight === quantity;
        add.disabled = quantity === null || Boolean(types && !type);
        pieceCount.textContent = quantity ? portion(product,quantity) + ' в ' + decimal.format(quantity) + ' кг' : '';
        minus.disabled = quantity !== null && quantity <= minimum;
        plus.disabled = quantity !== null && quantity >= maxQuantity;
        input.setAttribute('aria-invalid', String(quantity === null));
        error.textContent = quantity === null ? invalidQuantity(unit) : '';
        total.textContent = quantity === null ? '' : 'Ориентир · ' + lineAmount(product, quantity);
        const cookedLink = document.querySelector('[data-cooked-link]');
        if (cookedLink && quantity !== null) { const url = new URL(cookedLink.href); url.searchParams.set('weight', quantity); cookedLink.href = url.href; }
        add.textContent = types && !type ? 'Сначала выберите икру' : order.get(chosenKey()) === quantity ? 'В корзине · Открыть' : order.has(chosenKey()) ? 'Обновить количество' : 'Добавить в корзину';
      }
      input.addEventListener('input', refresh);
      document.addEventListener('fishcity:orderchange', () => {
        const saved = order.get(chosenKey());
        if (lastSaved !== saved) {
          input.value = decimal.format(saved || calculatedQuantity(product) || 1);
          lastSaved = saved;
        }
        refresh();
      });
      if (isWeighedCrayfish(product)) {
        const info = node('div','size-info');
        info.append(node('strong','','Вес одного рака'),pieceCount);
        purchase.before(info,sizeLinks(product,input));
        document.querySelector('.recommendations.alternatives')?.remove();
      }
      if (product.fish) purchase.before(node('p','fish-info','Расчёт за целую рыбу. Точный вес, возможность разделки и сумму уточним при заказе.'));
      purchase.replaceChildren(label, stepper, total, error, add, useWeight); refresh();
      wireSpiceOption(product, add);
    }
  }


  function wireSpiceOption(product, add) {
    const checkbox = byId('spice-option');
    if (!checkbox) return;
    checkbox.checked = order.has('p16');
    checkbox.addEventListener('change', () => {
      const feedback = byId('spice-feedback');
      if (order.has(product.id) && checkbox.checked) {
        setOrderQuantity('p16', 1);
        feedback.textContent = 'Специи добавлены отдельно: 1 шт., 5,00 BYN.';
      } else if (!checkbox.checked && order.has('p16')) {
        setOrderQuantity('p16', 0);
        feedback.textContent = 'Специи убраны из корзины.';
      } else {
        feedback.textContent = checkbox.checked ? 'Добавим 1 упаковку специй вместе с раками: +5,00 BYN.' : '';
      }
    });
  }

  function rememberCatalogPosition(event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    const link = event.target.closest('a.product-link, a.product-media');
    if (!link) return;
    const card = link.closest('[data-product-id]');
    const previous = { url: location.href, shown, top: window.scrollY, product: card.dataset.productId };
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

  function readQuantity(value, unit) {
    const raw = String(value).trim();
    const pattern = unit === 'кг' ? /^\d+(?:[.,]\d{1,3})?$/ : /^\d+$/;
    if (!pattern.test(raw)) return null;
    const quantity = Number(raw.replace(',', '.'));
    const step = unit === 'кг' ? 0.5 : 1;
    return quantity >= step && quantity <= maxQuantity && Number.isInteger(quantity / step) ? quantity : null;
  }

  const oldItems = new Map();
  function readOrder() {
    oldItems.clear();
    try {
      const stored = JSON.parse(localStorage.getItem(orderKey) || '{}');
      return new Map(Object.entries(stored).flatMap(([id, raw]) => {
        const product = skuFor(id);
        if (!product?.available) return [];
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
    if (!skuFor(id)?.available || (quantity !== 0 && readQuantity(quantity, countUnit(skuFor(id))) === null)) return;
    oldItems.delete(id);
    if (quantity === 0) order.delete(id);
    else order.set(id, quantity);
    saveOrder();
    updateOrderMarkers();
    if (id === 'p16') {
      const option = byId('spice-option');
      if (option) option.checked = quantity > 0;
      const feedback = byId('spice-feedback');
      if (feedback) feedback.textContent = quantity > 0 ? 'Специи добавлены отдельной позицией: ' + decimal.format(quantity) + ' шт., ' + lineAmount(productFor(id), quantity) + '.' : 'Специи убраны из корзины.';
    }
    document.dispatchEvent(new Event('fishcity:orderchange'));
  }

  function updateOrderMarkers() {
    const count = order.size + oldItems.size;
    if (orderCount.textContent !== String(count)) orderCount.textContent = count;
    for (const link of orderLinks) link.setAttribute('aria-label', 'Корзина, позиций: ' + count);

    for (const control of document.querySelectorAll('[data-card-order-product]')) updateCardOrder(control);
  }

  // Money is rounded per line, in kopecks. An open weight range has no upper bound.
  function rangeCents(product, quantity) {
    if (product.price === null) return null;
    const rate = Math.round(product.price * 100);
    return (product.fish || [1,1]).map(weight => weight === null ? null : Math.round(rate * quantity * weight));
  }
  function rangeLabel([low,high]) {
    const value = cents => currency.format(cents / 100);
    return (high === null ? 'от ' + value(low) : high === low ? value(low) : value(low) + '–' + value(high)) + ' BYN';
  }
  function lineAmount(product, quantity) {
    const range = rangeCents(product, quantity);
    return range ? rangeLabel(range) : 'Цена по запросу';
  }
  function orderSummary() {
    let low = 0, high = 0, missing = 0;
    for (const [id, quantity] of order) {
      const amount = rangeCents(skuFor(id), quantity);
      if (!amount) { missing++; continue; }
      low += amount[0];
      high = high === null || amount[1] === null ? null : high + amount[1];
    }
    const title = missing ? 'Товары с ценой' : 'Товары';
    const value = missing === order.size ? 'Уточнить при заказе' : rangeLabel([low,high]);
    const shipping = zones[zone];
    const fee = pickup ? 'По согласованию' : 'от ' + shipping.fee + ' BYN';
    const estimate = pickup ? value : missing ? 'Уточнить при заказе' : rangeLabel([low + shipping.fee * 100, null]);
    return { title, value, fee, estimate, payment: pickup ? 'Способ оплаты согласуем при подтверждении' : shipping.payment };
  }
  // The checkout draft lives in this document only. Only quantities and variant
  // keys are part of the saved shopping list.
  let checkoutStep = 0;
  let draft = {};
  const pickupAddress = 'Минск, ул. Киевская, 12';
  function canCollect() {
    return order.size > 0 && Array.from(order.keys()).every(k => isWeighedCrayfish(skuFor(k)));
  }
  function destinationLabel() { return pickup ? 'Самовывоз · ' + pickupAddress : zones[zone].label; }
  function shippingHint() {
    if (pickup) return pickupAddress + '. Пн–сб, 9:00–19:30. Возможность и время самовывоза согласуем отдельно.';
    return zone === 'minsk' ? 'Курьер в пределах МКАД. Оплата наличными или картой при получении.' :
      'Отправка маршрутным транспортом после полной предоплаты. Рейс и стоимость нужно согласовать.';
  }
  function refreshShipping() {
    const price = byId('order-estimate');
    if (!price) return;
    const totals = orderSummary();
    const invalid = orderContent.querySelector('.order-quantity-input[aria-invalid="true"]');
    price.textContent = invalid ? 'Проверьте количество' : totals.estimate;
    if (!invalid && !oldItems.size && !orderContent.querySelector('select:invalid')) byId('cart-error').textContent='';
    byId('goods-sum').textContent = invalid ? '—' : totals.value;
    byId('order-fee').textContent = totals.fee;
    byId('fee-label').textContent = pickup ? 'Самовывоз' : 'Доставка';
    byId('due-label').textContent = pickup ? 'За товары' : 'С доставкой';
    byId('order-payment').textContent = shippingHint();
    orderContent.querySelector('.order-copy-text')?.remove();
    const message = orderContent.querySelector('.order-status');
    if (message) message.textContent = '';
  }
  function shippingPanel() {
    const el = node('section','fc-receive');
    const label = node('label','','Способ получения');
    label.htmlFor = 'order-zone';
    const select = node('select','');
    select.id = label.htmlFor;
    select.append(new Option('Курьер · Минск','minsk'), new Option('Другой город Беларуси','belarus'));
    if (canCollect()) select.append(new Option('Самовывоз раков','pickup'));
    select.value = pickup ? 'pickup' : zone;
    select.addEventListener('change',() => {
      pickup = select.value === 'pickup';
      if (!pickup) chooseZone(select.value);

      if (checkoutStep === 1) {
        const offset = orderContent.querySelector('.fc-cart-scroll').scrollTop;
        renderOrder();
        orderContent.querySelector('.fc-cart-scroll').scrollTop = offset;
        byId('order-zone').focus({preventScroll:true});
      } else refreshShipping();
    });
    const note = node('p','fc-hint',shippingHint()); note.id = 'order-payment';
    el.append(label,select,note);
    if (!canCollect() && Array.from(order.keys()).some(key => isWeighedCrayfish(skuFor(key)))) {
      el.append(node('small','fc-hint','Самовывоз можно согласовать для отдельного заказа раков.'));
    }
    return el;
  }
  function itemTitle(product) {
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
  function orderRow(key, quantity) {
    const product = skuFor(key);
    const row = node('li', 'order-item');
    row.dataset.orderId = key;
    const copy = node('div', 'fc-line-name');
    const link = productLink('fc-line-title',product,itemTitle(product),variantOf(key) ? {roe:variantOf(key)} : {});
    copy.append(link);
    const caption = node('p','fc-hint');
    function updateCaption(qty) {
      const detail = isWeighedCrayfish(product) ? portion(product,qty) : product.fish ? 'За целую рыбу' : product.format;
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
      input.autocomplete = 'off';
      const key = name === 'address' ? addressKey : name;
      input.value = draft[key] || '';
      input.required = required;
      input.maxLength = type==='tel' ? 24 : type==='textarea' ? 350 : name==='address' ? 160 : 64;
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
    field('phone','Телефон','tel','+375 29 000-00-00',true);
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
    panel.append(node('p','fc-hint fc-wide','Можно оставить дату и время пустыми. Точный интервал согласует менеджер.'));
    field('note','Комментарий','textarea','Например, подарок к семейному ужину',false,true);
    panel.append(node('small','fc-hint fc-wide','* Обязательные поля. Для примера можно ввести вымышленные данные.'));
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
    const number = (draft.phone || '').trim();
    const digits = number.replace(/\D/g,'');
    check('phone', !/^\+?[\d ()-]+$/.test(number) || digits.length<9 || digits.length>15 ||
      (digits.startsWith('375') && digits.length!==12) ? 'Проверьте номер телефона' : '');
    check('city', (draft.city || '').trim().length<2 ? 'Укажите город' : '');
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
  // Pure data boundary for a future order API. No transmission, logging or storage of contacts.
  function buildOrderDraft() {
    const value = key => (draft[key] || '').trim();
    return {
      version:1, currency:'BYN',
      items:Array.from(order, ([key,qty]) => {
        const product = skuFor(key);
        return {productId:product.id, quantity:qty, unit:countUnit(product), roe:variantOf(key)||null};
      }),
      customer:{name:value('name'),phone:value('phone')},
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
        node('p','fc-hint',[variant, decimal.format(item.quantity)+' '+item.unit,portion(product,item.quantity)].filter(Boolean).join(' · ')));
      row.append(imageFor(product,'fc-cart-photo'),copy,node('strong','',lineAmount(product,item.quantity)));
      panel.append(row);
    }
    panel.append(button('fc-text-link','Изменить корзину',()=>goToStep(0)));
    return panel;
  }
  function canProceed() {
    const invalid = orderContent.querySelector('.order-quantity-input[aria-invalid="true"],select:invalid');
    const error = byId('cart-error');
    if (invalid || oldItems.size) {
      error.textContent = oldItems.size ? 'Проверьте позиции из предыдущей корзины.' :
        invalid.tagName==='SELECT' ? 'Выберите икру для каждого бокса.' : 'Уточните количество товара.';
      (invalid || orderContent.querySelector('.cart-review a'))?.focus();
      return false;
    }
    return order.size>0;
  }
  function goToStep(step) {
    if (step>checkoutStep && (!canProceed() || (checkoutStep===1 && !validDetails()))) return;
    checkoutStep=step;
    const title=renderOrder();
    title.focus({preventScroll:true});
  }
  function copyText() {
    // This action exports only the shopping list, never checkout fields.
    const lines = Array.from(order, ([key,quantity]) => {
      const product = skuFor(key);
      return [productName(product),variantLabel(key),decimal.format(quantity)+' '+countUnit(product),
        portion(product,quantity),lineAmount(product,quantity)].filter(Boolean).join(' · ');
    });
    const summary = orderSummary();
    return ['Список Fish City',...lines,summary.title+' · '+summary.value,
      destinationLabel()+' · '+summary.fee, summary.payment,
      pickup?'Самовывоз по согласованию':'С доставкой '+summary.estimate].join('\n');
  }
  function contactActions() {
    const actions=node('div','fc-contact-actions');
    const call=node('a','fc-text-link','Позвонить');
    call.href=phone;
    const feedback=node('span','order-status');
    feedback.setAttribute('role','status');
    const copy=button('fc-text-link order-copy','Скопировать список',async()=>{
      if (!canProceed()) return;
      const text=copyText();
      try {
        await navigator.clipboard.writeText(text);
        feedback.textContent='Список скопирован';
      } catch {
        actions.querySelector('textarea')?.remove();
        const area=node('textarea','order-copy-text');
        area.setAttribute('aria-label','Список товаров'); area.readOnly=true; area.rows=5; area.value=text;
        actions.append(area);
        area.focus(); area.select();
      }
    });
    actions.append(copy,call,feedback);
    return actions;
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
    panel.append(goods,fee,node('p','fc-hint fc-note','Точный вес, стоимость и время получения уточняются при подтверждении.'));
    if (!checkoutStep) panel.append(contactActions());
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
    const next=button('fc-primary-action',['Оформить заказ','Проверить заказ','Отправить заявку'][checkoutStep],
      ()=>{ if (checkoutStep<2) goToStep(checkoutStep+1); });
    next.disabled=checkoutStep===2;
    const error=node('p','fc-error');error.id='cart-error';error.setAttribute('role','alert');
    footer.append(error,summary,next);
    return footer;
  }
  function renderOrder() {
    if (!canCollect()) pickup=false;
    if (!order.size) { checkoutStep=0; draft={}; }
    const title=heading(['Корзина','Получение заказа','Проверка заказа'][checkoutStep],'order-title','order-title');
    const top=node('header','fc-cart-header');
    if (checkoutStep) {
      const back=button('fc-back','‹',()=>goToStep(checkoutStep-1));
      back.setAttribute('aria-label','Назад');top.append(back);
    }
    top.append(title);
    const steps=node('ol','fc-progress');
    steps.setAttribute('aria-label','Этапы оформления');
    if (order.size) {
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
        const before = typeof raw === 'number' && raw > 0 ? decimal.format(raw)+' '+product.unit+'. ' : '';
        warn.append(productLink('',product,product.title),' · '+before+'Проверьте количество. В сумму пока не входит. ',
          button('fc-text-link','Убрать',()=>{setOrderQuantity(id,0);renderOrder();}));
        main.append(warn);
      }
      if (order.size) {
        const list=node('ul','fc-lines');
        for (const [key,qty] of order) list.append(orderRow(key,qty));
        main.append(list,button('fc-text-link fc-continue','+ Продолжить покупки',()=>orderDialog.close()));
      } else {
        const empty=node('div','fc-empty');
        const image=node('img','');image.src=new URL('assets/optimized/crayfish-cutout.webp',siteRoot); image.alt='';
        const catalogLink=node('a','fc-primary-action','Выбрать продукты');catalogLink.href=new URL('catalog.html',siteRoot);
        empty.append(image,node('h3','',oldItems.size?'Проверьте список':'Корзина пока пуста'),
          node('p','fc-hint','Выберите размер раков или добавьте рыбу и морепродукты из каталога.'),catalogLink);
        main.append(empty);
      }
    } else {
      const note=node('div','fc-demo');
      note.append(node('strong','',checkoutStep===1?'Пробное оформление':'Заявка не отправлена'),
        node('p','',checkoutStep===1?'Данные останутся в этой вкладке. Отправка отключена.':'Это предварительный просмотр. Магазин не получит данные заказа.'));
      main.append(note,checkoutStep===1?checkoutFields():reviewPanel());
    }
    body.append(main);
    if (order.size) {
      const summary=totalsPanel();
      if (checkoutStep===1) main.querySelector('.fc-fields .fc-method-title').after(summary.querySelector('.fc-receive'));
      body.append(summary);
    } else body.classList.add('only-main');
    orderContent.append(body);
    if (order.size) orderContent.append(cartFooter());
    refreshShipping();
    return title;
  }
  function openOrder(opener) {
    checkoutStep = 0;
    orderOpener = opener;
    showDialog(orderDialog, renderOrder());
  }

  function focusOpener(opener, fallback) {
    const target = opener?.isConnected && opener.getClientRects().length ? opener : fallback;
    target?.focus({ preventScroll: true });
  }

  function wireCatalogInteractions() {
    for (const link of groupLinks) {
      link.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (defaultGroup) {
          const next = categoryUrl(link.dataset.group,link.dataset.preparation);
          if (next.pathname !== location.pathname) { location.assign(next); return; }
        }
        group = groups.has(link.dataset.group) ? link.dataset.group : '';
        preparation = group === 'crayfish' && Object.hasOwn(preparationWords, link.dataset.preparation)
          ? link.dataset.preparation : '';
        refreshCategories('');
        const outsideCatalog = !catalog.contains(link);
        if (outsideCatalog) search.value = '';
        updateFilters(outsideCatalog);
      });
    }
    search.addEventListener('input', () => updateFilters());
    search.form?.addEventListener('submit', event => event.preventDefault());
    category.addEventListener('change', () => updateFilters());
    sort.addEventListener('change', () => updateFilters());
    unavailable.addEventListener('change', () => updateFilters());
    reset.addEventListener('click', () => {
      group = defaultGroup;
      preparation = defaultPreparation;
      search.value = '';
      refreshCategories('');
      sort.value = 'default';
      unavailable.checked = false;
      updateFilters();
      search.focus({ preventScroll: true });
    });
    more.addEventListener('click', () => {
      shown += pageSize;
      render(true);
    });
    grid.addEventListener('click', rememberCatalogPosition);
    window.addEventListener('popstate', () => {
      readFilters();
      shown = pageSize;
      render();
    });
  }

  function syncOrder() {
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
    order = readOrder();
    for (const link of orderLinks) {
      link.addEventListener('click', event => {
        event.preventDefault();
        openOrder(event.currentTarget);
      });
      link.hidden = false;
    }
    orderDialog.addEventListener('close', () => {
      checkoutStep = 0;
      orderContent.replaceChildren();
      focusOpener(orderOpener, orderLinks[0]);
    });
    window.addEventListener('pagehide', () => {
      draft = {};
      if (orderDialog.open) orderDialog.close();
      orderContent.replaceChildren();
    });
    window.addEventListener('storage', event => {
      if (event.key === zoneKey || event.key === null) {
        if (orderDialog.open) return; // Keep the destination used by the open form.
        chooseZone(savedZone(), false);
      }
      if (event.key === orderKey || event.key === null) syncOrder();
    });
    window.addEventListener('pageshow', event => {
      if (event.persisted) { chooseZone(savedZone(),false); syncOrder(); }
    });
    updateOrderMarkers();
  }

  async function start() {
    if (catalog && canonicalSection(new URL(location.href).searchParams)) return;
    if (status) status.textContent = 'Загружаем каталог…';
    try {
      const response = await fetch(new URL('catalog-data.json', siteRoot));
      if (!response.ok) throw new Error('Catalog HTTP ' + response.status);
      const data = await response.json();
      categories = new Map(data.categories.map(entry => [entry.id, entry]));
      groups = new Set(data.categories.map(entry => entry.group));
      products = new Map(data.products.filter(product => categories.has(product.category)).map(product => {
        const entry = categories.get(product.category);
        const format = normalized(product.format);
        const productPreparation = entry.group === 'crayfish' ? { 'живые': 'live', 'вареные': 'boiled' }[format] || '' : '';
        const categoryWords = entry.group === 'crayfish' ? 'Раки' : entry.title;
        const crayfishWords = productPreparation ? 'рак рака раку раком раке раки раков ракам раками раках' : '';
        const large = originals[product.id];
        if (large) {
          product.image = 'assets/' + large + '.webp';
          product.imageWidth = 800;
          product.imageHeight = ['home/p35','home/p122','home/p146'].includes(large) ? 533 : 600;
        }
        const roe = entry.group === 'roe' && /горбуш|кеты|нерки|лососев/i.test(product.title) ? 'красная лососевая' : '';
        const searchIndex = tokens([
          product.title, product.format, product.details, categoryWords, preparationWords[productPreparation], crayfishWords, roe
        ].join(' '));
        return [product.id, { ...product, preparation: productPreparation, searchIndex, fish: fishRange(product) }];
      }));
    } catch {
      if (!catalog) return;
      status.textContent = 'Каталог не загрузился.';
      grid.replaceChildren(
        node('p', '', 'Каталог не загрузился. Повторите попытку.'),
        button('button', 'Загрузить ещё раз', event => {
          event.currentTarget.disabled = true;
          start();
        })
      );
      return;
    }

    if (catalog) {
      readFilters();
      const url = new URL(location.href);
      const legacyProduct = productFor(url.searchParams.get('product'));
      if (legacyProduct) {
        location.replace(productUrl(legacyProduct.id, currentFilters()));
        return;
      }
      if (url.searchParams.has('product')) {
        url.searchParams.delete('product');
        history.replaceState(history.state, '', url);
      }
    }
    if (hasOrder) {
      wireOrderInteractions();
      document.addEventListener('click', event => {
        const control = event.target.closest('[data-add-item]');
        if (!control) return;
        const product = productFor(control.dataset.addItem);
        const quantity = product && readQuantity(control.dataset.addQuantity || '1', countUnit(product));
        if (!product?.available || quantity === null) return;
        if (order.get(product.id) === quantity) openOrder(control);
        else { setOrderQuantity(product.id, quantity); control.textContent = 'В корзине · Открыть'; }
      });
    }
    if (productPage) updateProductPage();
    applyWeightSelection();
    if (!catalog) return;
    const previousPosition = catalogPosition();
    if (previousPosition) shown = previousPosition.shown;
    wireCatalogInteractions();
    render();
    const controls = byId('catalog-controls');
    if (controls) controls.hidden = false;
    if (sizesPage && !reset.hidden) catalog.querySelector('.compact-tools').open = true;
    if (previousPosition) restoreCatalogPosition(previousPosition);
    else if (sizesPage && selectedWeight) requestAnimationFrame(() => catalog.scrollIntoView({behavior:'instant'}));
  }

  if (!catalog && !productPage) {
    if (redirectLegacyCatalog()) return;
    window.addEventListener('hashchange', redirectLegacyCatalog);
  }
  if (catalog || hasOrder) start();
})();
