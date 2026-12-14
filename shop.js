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
  const units = ['кг', 'шт.', 'упак.'];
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
    image.src = product.image;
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

  function addButton(product) {
    const control = button('button product-add', '', event => {
      const weight = calculatedQuantity(product);
      if (order.has(product.id) && (!weight || order.get(product.id) === weight)) {
        openOrder(event.currentTarget);
      } else {
        setOrderQuantity(product.id, weight || 1);
      }
    });
    control.dataset.orderProduct = product.id;
    setAddLabel(control, product);
    return control;
  }

  function setAddLabel(control, product) {
    const inOrder = order.has(product.id);
    const weight = calculatedQuantity(product);
    const matchingWeight = weight && order.get(product.id) === weight;
    control.textContent = weight
      ? (matchingWeight ? 'В корзине — ' : inOrder ? 'Установить в корзине ' : 'Добавить в корзину ') + decimal.format(weight) + ' кг'
      : inOrder ? 'В корзине' : 'Добавить в корзину';
    control.setAttribute('aria-label', control.textContent + ': ' + productName(product));
    control.classList.toggle('button-outline', inOrder && (!weight || matchingWeight));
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
    note.append(node('p', '', 'Вес из калькулятора: ' + decimal.format(selectedWeight) + ' кг. Применяется к ракам при добавлении в корзину. Другие товары сохраняют обычное количество.'));
    const clear = node('a', '', 'Сбросить выбранный вес');
    const cleanUrl = new URL(location.href);
    cleanUrl.searchParams.delete('weight');
    clear.href = cleanUrl.href;
    clear.dataset.weightReset = '';
    note.append(clear);
    const anchor = catalog?.querySelector('.catalog-heading') || productPage?.querySelector('.product-view-purchase') || document.querySelector('.landing-breadcrumbs');
    if (productPage) anchor.prepend(note);
    else anchor.after(note);
  }

  function productOrderControls(product) {
    if (calculatedQuantity(product)) {
      const controls = node('div', 'product-order');
      controls.append(addButton(product));
      return controls;
    }
    const controls = node('div', 'product-order');
    controls.dataset.cardOrderProduct = product.id;
    const add = button('button product-add', 'Добавить в корзину', () => setOrderQuantity(product.id, 1));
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
    const formatted = decimal.format(quantity) + ' ' + (product.unit || 'шт.');
    add.hidden = quantity > 0;
    stepper.hidden = quantity === 0;
    increase.disabled = quantity >= maxQuantity;
    if (value.textContent !== formatted) value.textContent = formatted;
    if (active === add && add.hidden) focusOpener(increase.disabled ? decrease : increase);
    if (stepper.hidden && stepper.contains(active)) focusOpener(add);
    if (active === increase && increase.disabled) focusOpener(decrease);
  }

  function stepOrderQuantity(id, step) {
    const quantity = Math.round(((order.get(id) || 0) + step) * 1000) / 1000;
    setOrderQuantity(id, Math.max(0, Math.min(maxQuantity, quantity)));
  }

  function productCard(product) {
    const card = node('article', 'product-card');
    card.dataset.productId = product.id;
    const filters = currentFilters();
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
    if (product.format) copy.append(node('p', 'product-meta', product.format));
    if (!product.available) copy.append(node('p', 'product-stock', 'Недоступно'));
    const bottom = node('div', 'product-bottom');
    if (product.available) bottom.append(priceNode(product, 'product-price'), productOrderControls(product));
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
    const unitOrder = units.indexOf(first.unit) - units.indexOf(second.unit);
    return unitOrder || (descending ? second.price - first.price : first.price - second.price);
  }

  function render(append = false) {
    const query = normalized(search.value);
    const words = query ? query.split(' ') : [];
    matches = Array.from(products.values()).filter(product =>
      (!group || categories.get(product.category).group === group) &&
      (!preparation || product.preparation === preparation) &&
      (!category.value || product.category === category.value) &&
      (unavailable.checked || product.available) &&
      words.every(word => product.searchIndex.includes(word))
    );
    if (sort.value === 'name') matches.sort((a, b) => alphabet.compare(a.title, b.title));
    if (sort.value === 'price-asc') matches.sort((a, b) => comparePrice(a, b, false));
    if (sort.value === 'price-desc') matches.sort((a, b) => comparePrice(a, b, true));
    if (sort.value === 'default' && !group && !category.value && !query) {
      const first = firstProducts.map(productFor).filter(product => matches.includes(product));
      matches = first.concat(matches.filter(product => !first.includes(product)));
    }

    const start = append ? grid.childElementCount : 0;
    const cards = matches.slice(start, shown).map(productCard);
    if (append) grid.append(...cards);
    else grid.replaceChildren(...cards);
    if (!matches.length) {
      status.textContent = 'Ничего не нашли. Попробуйте другой запрос или сбросьте фильтры.';
    } else {
      status.textContent = 'Показано ' + Math.min(shown, matches.length) + ' из ' + matches.length;
    }
    if (append && shown >= matches.length && document.activeElement === more && cards.length) {
      cards[0].querySelector('.product-link').focus({ preventScroll: true });
    }
    more.hidden = shown >= matches.length;
    reset.hidden = !(group || category.value || search.value || sort.value !== 'default' || unavailable.checked);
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
    returnLink.href = back.href;

    const purchase = productPage.querySelector('[data-product-purchase]');
    const product = purchase && productFor(purchase.dataset.productPurchase);
    if (hasOrder && product?.available && !purchase.dataset.ready) {
      purchase.dataset.ready = 'true';
      const label = node('label', 'purchase-quantity-label', 'Количество, ' + (product.unit || 'шт.'));
      const input = node('input', 'purchase-quantity');
      input.type = 'text'; input.inputMode = product.unit === 'кг' ? 'decimal' : 'numeric';
      input.value = decimal.format(calculatedQuantity(product) || order.get(product.id) || 1);
      input.maxLength = 8; input.id = 'purchase-quantity'; label.htmlFor = input.id;
      const step = product.unit === 'кг' ? 0.5 : 1;
      const minimum = product.unit === 'кг' ? 0.001 : 1;
      const minus = button('purchase-step', '−', () => change(-step));
      const plus = button('purchase-step', '+', () => change(step));
      minus.setAttribute('aria-label', 'Уменьшить количество на ' + decimal.format(step) + ' ' + product.unit);
      plus.setAttribute('aria-label', 'Увеличить количество на ' + decimal.format(step) + ' ' + product.unit);
      const stepper = node('div','purchase-stepper'); stepper.append(minus,input,plus);
      function change(delta) {
        const current = readQuantity(input.value, product.unit) || 1;
        input.value = decimal.format(Math.max(minimum, Math.min(maxQuantity, Math.round((current + delta) * 1000) / 1000)));
        refresh();
      }
      const error = node('p', 'order-error'); error.id = 'purchase-error'; error.setAttribute('aria-live','polite');
      input.setAttribute('aria-describedby', error.id);
      const total = node('p', 'purchase-total'); total.setAttribute('aria-live','polite');
      const add = button('button product-add', '', () => {
        const quantity = readQuantity(input.value, product.unit);
        if (quantity === null) return;
        if (order.get(product.id) === quantity) openOrder(add);
        else {
          setOrderQuantity(product.id, quantity);
          const spice = byId('spice-option');
          if (spice?.checked && productFor('p16')?.available) setOrderQuantity('p16', order.get('p16') || 1);
          refresh();
        }
      });
      function refresh() {
        const quantity = readQuantity(input.value, product.unit);
        add.disabled = quantity === null;
        minus.disabled = quantity !== null && quantity <= minimum;
        plus.disabled = quantity !== null && quantity >= maxQuantity;
        input.setAttribute('aria-invalid', String(quantity === null));
        error.textContent = quantity === null ? (product.unit === 'кг' ? 'Введите вес от 0,001 до 999 кг.' : 'Введите целое количество от 1 до 999.') : '';
        total.textContent = quantity === null ? '' : 'Ориентировочно: ' + lineAmount(product, quantity);
        const cookedLink = document.querySelector('[data-cooked-link]');
        if (cookedLink && quantity !== null) { const url = new URL(cookedLink.href); url.searchParams.set('weight', quantity); cookedLink.href = url.href; }
        add.textContent = order.get(product.id) === quantity ? 'В корзине · Открыть' : order.has(product.id) ? 'Обновить количество в корзине' : 'Добавить в корзину';
      }
      input.addEventListener('input', refresh);
      window.addEventListener('storage', refresh);
      document.addEventListener('fishcity:orderchange', refresh);
      purchase.replaceChildren(label, stepper, total, error, add); refresh();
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
    return quantity > 0 && quantity <= maxQuantity ? quantity : null;
  }

  function readOrder() {
    try {
      const stored = JSON.parse(localStorage.getItem(orderKey) || '{}');
      return new Map(Object.entries(stored).flatMap(([id, raw]) => {
        const product = productFor(id);
        if (!product?.available) return [];
        const quantity = readQuantity(raw, product.unit);
        return quantity === null ? [] : [[id, quantity]];
      }));
    } catch {
      return new Map();
    }
  }

  function saveOrder() {
    try {
      localStorage.setItem(orderKey, JSON.stringify(Object.fromEntries(order)));
    } catch {
      // The current list still works when browser storage is restricted.
    }
  }

  function setOrderQuantity(id, quantity) {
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
    if (orderCount.textContent !== String(order.size)) orderCount.textContent = order.size;
    for (const link of orderLinks) link.setAttribute('aria-label', 'Корзина, позиций: ' + order.size);
    for (const control of document.querySelectorAll('[data-order-product]')) {
      setAddLabel(control, productFor(control.dataset.orderProduct));
    }
    for (const control of document.querySelectorAll('[data-card-order-product]')) updateCardOrder(control);
  }

  function lineCents(product, quantity) {
    if (product.price === null) return null;
    return Math.round(Math.round(product.price * 100) * Math.round(quantity * 1000) / 1000);
  }

  function lineAmount(product, quantity) {
    const cents = lineCents(product, quantity);
    return cents === null ? 'Цена по запросу' : currency.format(cents / 100) + ' BYN';
  }

  function orderSummary() {
    let cents = 0;
    let missingPrices = 0;
    for (const [id, quantity] of order) {
      const amount = lineCents(productFor(id), quantity);
      if (amount === null) missingPrices += 1;
      else cents += amount;
    }
    const title = missingPrices ? 'Ориентир по позициям с ценой' : 'Ориентировочная сумма';
    const value = missingPrices === order.size ? 'Уточнить при заказе' : currency.format(cents / 100) + ' BYN';
    return { title, value };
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
    input.inputMode = product.unit === 'кг' ? 'decimal' : 'numeric';
    input.value = decimal.format(quantity);
    input.maxLength = 8;
    input.setAttribute('aria-label', 'Количество: ' + productName(product));
    label.append(input, node('span', '', product.unit || 'шт.'));
    const error = node('p', 'order-error', '');
    error.id = 'quantity-error-' + product.id;
    error.hidden = true;
    error.setAttribute('aria-live', 'polite');
    const amount = node('strong', 'order-line-price', lineAmount(product, quantity));

    function updateQuantity() {
      const next = readQuantity(input.value, product.unit);
      if (next === null) {
        error.textContent = product.unit === 'кг'
          ? 'Введите вес от 0,001 до 999 кг.'
          : 'Введите целое количество от 1 до 999.';
        error.hidden = false;
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', error.id);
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
    controls.append(label, amount, remove, error);
    row.append(copy, controls);
    return row;
  }

  function copyText() {
    const lines = Array.from(order, ([id, quantity]) => {
      const product = productFor(id);
      return productName(product) + ' — ' + decimal.format(quantity) + ' ' + (product.unit || 'шт.') + ', ' + lineAmount(product, quantity);
    });
    const summary = orderSummary();
    return ['Заказ Fish City', ...lines, summary.title + ': ' + summary.value].join('\n');
  }

  function renderOrder() {
    const title = heading('Корзина', 'order-title', 'order-title');
    if (!order.size) {
      orderContent.replaceChildren(title, node('p', 'order-empty', 'Корзина пуста. Добавьте товары из каталога.'));
      return title;
    }
    const totals = orderSummary();
    const total = node('p', 'order-total');
    const summary = { label: node('span', '', totals.title), value: node('strong', '', totals.value) };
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
      title, rows, total,
      node('p', 'order-note', 'Наличие, вес и итоговую сумму уточнит менеджер при заказе.'),
      actions, feedback
    );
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
      group = '';
      preparation = '';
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
      if (event.key === orderKey || event.key === null) syncOrder();
    });
    window.addEventListener('pageshow', event => {
      if (event.persisted) syncOrder();
    });
    updateOrderMarkers();
  }

  async function start() {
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
        const searchIndex = normalized([
          product.title, product.format, product.details, categoryWords, preparationWords[productPreparation], crayfishWords
        ].join(' '));
        return [product.id, { ...product, preparation: productPreparation, searchIndex }];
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
        const quantity = product && readQuantity(control.dataset.addQuantity || '1', product.unit);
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
    if (previousPosition) restoreCatalogPosition(previousPosition);
  }

  if (!catalog && !productPage) {
    if (redirectLegacyCatalog()) return;
    window.addEventListener('hashchange', redirectLegacyCatalog);
  }
  if (catalog || hasOrder) start();
})();
