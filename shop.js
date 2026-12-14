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
  let zone = savedZone();
  function savedZone() {
    try { return localStorage.getItem(zoneKey) === 'belarus' ? 'belarus' : 'minsk'; }
    catch { return 'minsk'; }
  }
  function chooseZone(id, persist = true) {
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
    if (byId('order-zone')) {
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
    note.append(node('p', '', 'Вес раков · ' + decimal.format(selectedWeight) + ' кг'));
    const clear = node('a', '', 'Сбросить вес');
    const cleanUrl = new URL(location.href);
    cleanUrl.searchParams.delete('weight');
    clear.href = cleanUrl.href;
    clear.dataset.weightReset = '';
    note.append(clear);
    const anchor = catalog?.querySelector('.catalog-heading') || productPage?.querySelector('.product-view-purchase') || document.querySelector('.landing-breadcrumbs');
    if (productPage) return;
    anchor.after(note);
  }

  function productOrderControls(product) {
    const controls = node('div', 'product-order');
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
    const total = controls.querySelector('.size-total');
    if (total) {
      total.textContent = lineAmount(product, target);
      total.hidden = !quantity && !calculatedQuantity(product);
      add.textContent = calculatedQuantity(product) ? 'В корзину' : 'В корзину · 1 кг';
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
      copy.append(node('p','product-meta', size.count));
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
      let lastSaved = order.get(product.id);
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
        if (order.get(product.id) === quantity) openOrder(add);
        else {
          setOrderQuantity(product.id, quantity);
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
        add.disabled = quantity === null;
        minus.disabled = quantity !== null && quantity <= minimum;
        plus.disabled = quantity !== null && quantity >= maxQuantity;
        input.setAttribute('aria-invalid', String(quantity === null));
        error.textContent = quantity === null ? invalidQuantity(unit) : '';
        total.textContent = quantity === null ? '' : 'Ориентир · ' + lineAmount(product, quantity);
        const cookedLink = document.querySelector('[data-cooked-link]');
        if (cookedLink && quantity !== null) { const url = new URL(cookedLink.href); url.searchParams.set('weight', quantity); cookedLink.href = url.href; }
        add.textContent = order.get(product.id) === quantity ? 'В корзине · Открыть' : order.has(product.id) ? 'Обновить количество в корзине' : 'Добавить в корзину';
      }
      input.addEventListener('input', refresh);
      document.addEventListener('fishcity:orderchange', () => {
        const saved = order.get(product.id);
        if (lastSaved !== saved) {
          input.value = decimal.format(saved || calculatedQuantity(product) || 1);
          lastSaved = saved;
        }
        refresh();
      });
      if (isWeighedCrayfish(product)) {
        const info = node('div','size-info');
        info.append(node('strong','','Вес одного рака'),node('span','',sizeOf(product).count));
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
        const product = productFor(id);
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
      for (const [id,qty] of order) saved.set(id, productFor(id).fish ? { pieces: qty } : qty);
      localStorage.setItem(orderKey, JSON.stringify(Object.fromEntries(saved)));
    } catch {
      // The current list still works when browser storage is restricted.
    }
  }

  function setOrderQuantity(id, quantity) {
    if (!productFor(id)?.available || (quantity !== 0 && readQuantity(quantity, countUnit(productFor(id))) === null)) return;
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
      const amount = rangeCents(productFor(id), quantity);
      if (!amount) { missing++; continue; }
      low += amount[0];
      high = high === null || amount[1] === null ? null : high + amount[1];
    }
    const title = missing ? 'Товары с ценой' : 'Товары';
    const value = missing === order.size ? 'Уточнить при заказе' : rangeLabel([low,high]);
    const shipping = zones[zone];
    const fee = 'от ' + shipping.fee + ' BYN';
    const estimate = missing ? 'Уточнить при заказе' : rangeLabel([low + shipping.fee * 100, null]);
    return { title, value, fee, estimate, payment: shipping.payment };
  }
  function refreshShipping() {
    if (!byId('order-zone')) return;
    const totals = orderSummary();
    const invalid = orderContent.querySelector('[aria-invalid="true"]');
    byId('order-fee').textContent = 'Доставка · ' + totals.fee;
    byId('order-payment').textContent = totals.payment;
    byId('order-estimate').textContent = invalid ? 'Проверьте количество' : totals.estimate;
    byId('goods-sum').textContent = invalid ? '—' : totals.value;
    orderContent.querySelector('.order-copy-text')?.remove();
    orderContent.querySelector('.order-status').textContent = '';
  }
  function shippingPanel() {
    const el = node('div','shipping-panel');
    const label = node('label','','Куда доставить');
    label.htmlFor = 'order-zone';
    const select = node('select','');
    select.id = label.htmlFor;
    for (const [key,details] of Object.entries(zones)) select.append(new Option(details.label,key));
    select.value = zone;
    select.addEventListener('change',() => chooseZone(select.value));
    const fee = node('strong',''); fee.id = 'order-fee';
    const payment = node('span',''); payment.id = 'order-payment';
    const estimate = node('p','order-total');
    const price = node('strong',''); price.id = 'order-estimate';
    estimate.setAttribute('aria-live','polite');
    estimate.append(node('span','','С доставкой'),price);
    el.append(label, select, fee, payment, estimate);
    return el;
  }

  function orderRow(product, quantity, summary) {
    const row = node('li', 'order-item');
    row.dataset.orderId = product.id;
    const copy = node('div', 'order-item-copy');
    const title = node('strong', 'order-item-title');
    title.append(productLink('', product, product.title));
    copy.append(title);
    if (product.format) copy.append(node('p', 'product-meta', product.format));
    copy.append(node('p', 'order-unit-price', priceLabel(product)));
    const controls = node('div', 'order-item-controls');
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
      input.value = decimal.format(Math.min(maxQuantity, Math.max(step, (readQuantity(input.value,unit) || order.get(product.id)) + delta)));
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
    error.id = 'quantity-error-' + product.id;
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
      setOrderQuantity(product.id, next);
      amount.textContent = lineAmount(product, next);
      const totals = orderSummary();
      summary.label.textContent = totals.title;
      summary.value.textContent = totals.value;
      refreshShipping();
      return true;
    }

    input.addEventListener('input', updateQuantity);
    input.addEventListener('change', () => {
      if (updateQuantity()) input.value = decimal.format(order.get(product.id));
    });
    const remove = button('order-remove', 'Убрать', () => {
      setOrderQuantity(product.id, 0);
      renderOrder();
      byId('order-title').focus({ preventScroll: true });
    });
    remove.setAttribute('aria-label', 'Убрать из корзины ' + productName(product));
    controls.append(picker, amount, remove, error);
    row.append(copy, controls);
    return row;
  }

  function copyText() {
    const lines = Array.from(order, ([id, quantity]) => {
      const product = productFor(id);
      return productName(product) + ' — ' + decimal.format(quantity) + ' ' + countUnit(product) + ', ' + lineAmount(product, quantity);
    });
    const summary = orderSummary();
    return ['Заказ Fish City', ...lines, summary.title + ': ' + summary.value, zones[zone].label + ' · доставка ' + summary.fee,
      summary.payment, 'С доставкой ' + summary.estimate, 'Точный вес и стоимость доставки уточняются при заказе.'].join('\n');
  }

  function renderOrder() {
    const title = heading('Корзина', 'order-title', 'order-title');
    const warning = [];
    for (const [id,raw] of oldItems) {
      const product = productFor(id);
      const el = node('p','cart-review');
      const before = typeof raw === 'number' && raw > 0 ? decimal.format(raw) + ' ' + product.unit + '. ' : '';
      el.append(productLink('',product,product.title), ' · ' + before + 'Уточните количество. В сумму пока не входит. ',
        button('order-remove','Убрать', () => { setOrderQuantity(id, 0); renderOrder(); }));
      warning.push(el);
    }
    if (!order.size) {
      orderContent.replaceChildren(title, ...warning);
      if (!warning.length) orderContent.append(node('p', 'order-empty', 'Корзина пуста. Добавьте товары из каталога.'));
      return title;
    }
    const totals = orderSummary();
    const total = node('p', 'order-total');
    const summary = { label: node('span', '', totals.title), value: node('strong', '', totals.value) };
    summary.value.id = 'goods-sum';
    total.append(summary.label, summary.value);
    const rows = node('ul', 'order-list');
    for (const [id, quantity] of order) rows.append(orderRow(productFor(id), quantity, summary));
    const actions = node('div', 'order-actions');
    const call = node('a', 'button order-call', 'Позвонить для заказа');
    call.href = phone;
    const feedback = node('p', 'order-status', '');
    feedback.setAttribute('role', 'status');
    const copy = button('button button-outline order-copy', 'Скопировать список', async () => {
      const invalid = rows.querySelector('[aria-invalid="true"]');
      if (invalid) {
        invalid.focus();
        return;
      }
      const text = copyText();
      try {
        await navigator.clipboard.writeText(text);
        feedback.textContent = 'Список скопирован.';
      } catch {
        const area = node('textarea', 'order-copy-text');
        area.readOnly = true;
        area.value = text;
        area.rows = Math.min(order.size + 3, 10);
        area.setAttribute('aria-label', 'Список заказа для копирования');
        orderContent.querySelector('.order-copy-text')?.remove();
        feedback.after(area);
        feedback.textContent = 'Выделите список и скопируйте его.';
        area.focus();
        area.select();
      }
    });
    call.addEventListener('click', event => {
      const invalid = rows.querySelector('[aria-invalid="true"]');
      if (invalid) {
        event.preventDefault();
        invalid.focus();
      }
    });
    actions.append(call, copy);
    orderContent.replaceChildren(
      title, ...warning, rows, total, shippingPanel(),
      node('p', 'order-note', 'Итог зависит от фактического веса и адреса. При заказе уточним наличие, сумму и время доставки.'),
      actions, feedback
    );
    refreshShipping();
    return title;
  }

  function openOrder(opener) {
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
    orderDialog.addEventListener('close', () => focusOpener(orderOpener, orderLinks[0]));
    window.addEventListener('storage', event => {
      if (event.key === zoneKey || event.key === null) chooseZone(savedZone(), false);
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

