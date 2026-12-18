(() => {
  'use strict';
  const hero = document.querySelector('[data-picks]');
  if (hero) {
    const choices = JSON.parse(hero.dataset.picks);
    const groups = [...hero.querySelectorAll('.catch-group')];
    const image = hero.querySelector('img');
    const buy = hero.querySelector('[data-fast-buy]');
    function pick() {
      const index = groups.reduce((n, group) => n * group.children.length +
        [...group.children].findIndex(b => b.getAttribute('aria-pressed') === 'true'), 0);
      const item = choices[index];
      const link = hero.querySelector('.catch-result a');
      link.href = item.link;
      link.textContent = image.alt = item.name;
      hero.querySelector('.catch-result span').textContent = item.note;
      hero.querySelector('.catch-result strong').textContent = item.amount;
      image.srcset = item.src + ' 640w, ' + item.large + ' 1280w';
      image.src = item.src;
      buy.dataset.fastBuy = item.sku;
      buy.dataset.count = item.qty;
      document.dispatchEvent(new Event('fishcity:pick'));
      document.dispatchEvent(new CustomEvent('fishcity:offer', {detail:item}));
    }
    for (const group of groups) {
      group.addEventListener('click', event => {
        if (!event.target.matches('button')) return;
        for (const btn of group.children) btn.setAttribute('aria-pressed', String(btn === event.target));
        pick();
      });
    }
    // Plain links still open the matching product when JavaScript is unavailable.
    for (const link of document.querySelectorAll('[data-series]')) {
      const index = choices.findIndex(item => item.sku === link.dataset.series);
      if (index < 0) continue;
      link.href = '#delivery-help';
      link.addEventListener('click', () => groups[0].children[index].click());
    }
    hero.querySelector('.catch-switch').hidden = false;
  }

  const tool = document.querySelector('.read-tool[data-portion]');
  if (tool) {
    const pieces = tool.querySelector('input');
    const size = tool.querySelector('select');
    const result = tool.querySelector('output');
    const action = tool.querySelector('a');
    function measure() {
      const total = Number(pieces.value) * Number(size.value);
      tool.querySelector('b').textContent = pieces.value;
        result.textContent = total.toLocaleString('ru-RU') + ' кг · около ' + total * 20 + ' средних раков';
        action.textContent = 'К варёным ракам по 40–60 г →';
        action.href = 'products/p9.html?weight=' + total + '&guests=' + pieces.value +
          '&meal=' + (size.value === '1' ? 'main' : 'side');
    }
    tool.addEventListener('input', measure);
    window.addEventListener('pageshow', measure);
    measure();
    tool.hidden = false;
  }
})();

// A tool recommends one specific purchasable SKU. It never changes a cart by itself.
(() => {
  const root = document.querySelector('[data-picker]');
  if (!root) return;
  const key = root.dataset.picker;
  const fields = [...root.querySelectorAll('select')];
  const find = selector => root.querySelector('.kit-result ' + selector);
  const money = cents => (cents/100).toLocaleString('ru-BY',{minimumFractionDigits:2, maximumFractionDigits:2})+' BYN';
  const amount = n => n.toLocaleString('ru-BY');
  let active;
  function announce() {
    if (active) document.dispatchEvent(new CustomEvent('fishcity:estimate', {detail:active}));
  }
  document.addEventListener('fishcity:catalog', ({detail}) => {
    const {rangeCents, fishRange, countUnit} = window.fishCityPricing;
    const ids = new Set(document.querySelector('[data-members]').dataset.members.split(' '));
    const stock = detail.products.filter(p => p.available && ids.has(p.id))
      .map(p => ({...p,fish:fishRange(p)}));
    const byNumber = n => stock.find(p => p.id === 'p'+n);
    function update(event) {
      const [a,b,c] = fields.map(field => field.value);
      let p, qty = 1, reason = '', missing = 'Попробуйте изменить параметры.';
      if (key === 'krasnaya-ikra') {
        p = stock.filter(x => x.title.toLowerCase().includes('икра '+a) && (b === 'any' || x.details.includes('Упаковка: '+b)))
          .sort((x,y) => x.price - y.price)[0];
        if (p) reason = p.details.split('Упаковка: ')[1].replace('железная','металлическая') + ' · ' + money(Math.round(p.price * 10000 / parseInt(p.format))) + ' за 100 г';
        else missing = 'Для этого вкуса нет такой упаковки. Выберите «Любая» или другой вкус.';
      } else if (key === 'zhivaya-ryba') {
        qty = Number(b);
        const options = stock.filter(x => x.title.toLowerCase().includes(a.toLowerCase()) &&
          x.fish?.[1] != null);
        const max = x => rangeCents(x,qty)[1];
        const size = x => x.fish[1];
        p = options.filter(x => max(x) <= c * 100).sort((x,y) => size(y)-size(x))[0];
        if (p) reason = 'Остаток бюджета при максимальном весе — ' + money(c*100-max(p)) + '.';
        else if (options.length) missing = 'Для такого количества нужен бюджет от ' + money(Math.min(...options.map(max))) +
          '. Увеличьте бюджет или уменьшите количество.';
      } else {
        const packages = key === 'stejki-i-file' && ['53','54'].includes(a);
        const step = packages ? 400 : 500;
        const grams = key === 'kraby' ? a*b : key === 'forel' ? b*c : Number(b);
        const units = Math.ceil(grams/step);
        const extra = units*step - grams;
        p = byNumber(key === 'kraby' ? 111 : a);
        qty = packages ? units : units/2;
        reason = 'По рецепту ' + grams + ' г, к покупке ' + units*step + ' г. ' +
          (extra ? 'Остаток ' + extra + ' г.' : 'Без остатка.');
      }
      find('img').hidden = find('.kit-actions').hidden = !p;
      if (p) {
        const [low,high] = rangeCents(p,qty);
        const total = low===high ? money(low) : money(low).replace(' BYN','')+'–'+money(high);
        const link = 'products/'+p.id+'.html?section='+key+'&qty='+qty;
        find('img').src = p.image;
        const title = p.title.replace(/(\d)г\b/g,'$1 г').replace(/(\d)г(?=,|$)/g,'$1 г')
          .replace('“','«').replace('”','»').replace('Черная','Чёрная').replace('варено-морож.', 'варёно-мороженое');
        find('h3').textContent = title;
        find('p').textContent = reason;
        find('strong').textContent = amount(qty)+' '+countUnit(p)+' · '+total;
        find('.kit-open').href = link;
        active = {sku:p.id,name:title,qty:String(qty),amount:total,low,high,link};
      } else {
        active = null;
        find('h3').textContent = 'Нет подходящего варианта';
        find('p').textContent = missing;
        find('strong').textContent = '';
      }
      document.dispatchEvent(new CustomEvent('fishcity:estimate', {
        detail:active && {...active,initial:!event}
      }));
    }
    root.addEventListener('change',update);
    find('a[href="#delivery-help"]').addEventListener('click',announce);
    document.querySelector('[data-picker-link]').addEventListener('click', announce);
    window.addEventListener('pageshow', () => update());

    update();
    root.hidden = false;
    document.querySelector('[data-picker-link]').hidden = false;
    if (location.hash === '#picker') {
      announce();
      root.scrollIntoView({behavior:'instant'});
    }
  },{once:true});
})();
