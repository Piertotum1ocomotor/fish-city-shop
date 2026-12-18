(() => {
  'use strict';
  const root = document.getElementById('delivery-help');
  const hero = document.querySelector('[data-picks]');
  if (!root || !hero) return;

  const get = id => root.querySelector('#consult-' + id);
  const units = JSON.parse(root.dataset.units);
  const zones = root.querySelector('.consult-zones');
  const checkout = get('checkout');
  const money = new Intl.NumberFormat('ru-BY', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  let zone = zones.querySelector('[aria-pressed="true"]');
  const source = get('source');
  let fromHero = JSON.parse(hero.dataset.picks)[0];
  let estimate;
  let item = fromHero;

  function update() {
    const {sku, name, qty, amount, low, high} = item;
    const fee = Number(zone.dataset.fee);
    const known = Number.isSafeInteger(low) && low > 0;
    const total = known ? 'от ' + money.format((low + fee * 100) / 100) + ' BYN' : 'Уточнить при заказе';
    const delivery = 'от ' + fee + ' BYN';
    const weight = !known || low !== high || units[sku] === 'кг';
    const quantity = String(qty).replace('.', ',') + ' ' + units[sku];
    get('product').textContent = name;
    get('quantity').textContent = 'Товар · ' + quantity;
    get('fee').textContent = delivery;
    get('price').textContent = amount;
    get('weight').hidden = !weight;
    get('total').textContent = total;
    checkout.dataset.offerItem = sku;
    checkout.dataset.count = qty;
    checkout.dataset.zone = zone.dataset.zone;
    document.dispatchEvent(new Event('fishcity:offerchange'));
  }

  document.addEventListener('fishcity:offer', event => {
    if (!Object.hasOwn(units, event.detail?.sku)) return;
    fromHero = event.detail;
    choose('hero');
  });
  function choose(origin) {
    const describe = offer => offer.name+' · '+String(offer.qty).replace('.',',')+' '+units[offer.sku];
    source.options[0].textContent = describe(fromHero);
    if (estimate) source.options[1].textContent = describe(estimate);
    source.closest('label').hidden = !estimate || (estimate.sku===fromHero.sku && estimate.qty===fromHero.qty);
    source.value = estimate ? origin : 'hero';
    item = source.value === 'hero' ? fromHero : estimate;
    get('caption').textContent = describe(item).replace(/(\d) (г|кг|шт\.|упак\.)/g,'$1\u00a0$2');
    update();
  }
  source.addEventListener('change', () => choose(source.value));
  document.querySelector('.offer-links a[href="#delivery-help"]').addEventListener('click', () => choose('hero'));
  document.addEventListener('fishcity:estimate', event => {
    estimate = event.detail;
    choose(estimate?.initial ? source.value : 'tool');
  });
  function selectZone(button) {
    zone = button;
    for (const option of zones.querySelectorAll('button')) {
      option.setAttribute('aria-pressed',String(option === zone));
      document.getElementById(option.getAttribute('aria-controls')).hidden = option !== zone;
    }
    update();
  }
  for (const button of zones.querySelectorAll('button')) {
    button.addEventListener('click', () => selectZone(button));
  }
  document.addEventListener('fishcity:destination', ({detail}) => {
    const button = [...zones.querySelectorAll('button')].find(b => b.dataset.zone === detail);
    if (button) selectZone(button);
  });
  update();
  zones.hidden = false;
  root.querySelector('.consult-bill').hidden = false;
})();
