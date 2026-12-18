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
    }
    for (const group of groups) {
      group.addEventListener('click', event => {
        if (!event.target.matches('button')) return;
        for (const btn of group.children) btn.setAttribute('aria-pressed', String(btn === event.target));
        pick();
      });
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
      if (tool.dataset.portion === 'ikra') {
        const [grams,id] = [[100,74],[200,75],[250,77],[500,76]].find(([g]) => g >= total);
        result.textContent = 'Понадобится ' + total + ' г икры';
        action.textContent = 'Банка горбуши с подходящим весом · ' + grams + ' г →';
        action.href = 'products/p' + id + '.html?section=krasnaya-ikra';
      } else {
        result.textContent = total.toLocaleString('ru-RU') + ' кг · около ' + total * 20 + ' средних раков';
        action.textContent = 'К варёным ракам по 40–60 г →';
        action.href = 'products/p9.html?weight=' + total + '&guests=' + pieces.value +
          '&meal=' + (size.value === '1' ? 'main' : 'side');
      }
    }
    tool.addEventListener('input', measure);
    window.addEventListener('pageshow', measure);
    measure();
    tool.hidden = false;
  }
})();
