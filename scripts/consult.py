"""Delivery estimate for the shared checkout."""
import json
from html import escape


def render(key, products):
    from editorial import members

    units = {}
    for sku,p in members(key,products).items():
        whole = p['category'] in ('zhivaya-ryba','ohlazhdennaya-ryba','zamorozhennaya-ryba')
        units[sku] = 'шт.' if whole else p['unit']
    return f'''<section id="delivery-help" class="consult" aria-labelledby="consult-heading"
      data-units="{escape(json.dumps(units, ensure_ascii=False))}">
      <div class="market-wrap consult-grid">
        <div class="consult-info">
          <h2 id="consult-heading">Доставка и оплата</h2>
          <div class="consult-zones" role="group" aria-label="Куда доставить" hidden>
            <button type="button" aria-pressed="true" aria-controls="consult-minsk" data-fee="15" data-zone="minsk">Минск в пределах МКАД</button>
            <button type="button" aria-pressed="false" aria-controls="consult-belarus" data-fee="20" data-zone="belarus">Другой город Беларуси</button>
          </div>
          <div id="consult-minsk">
            <h3>Курьером по Минску</h3>
            <p>Привезём заказ в течение 2 часов после оформления. Точное время согласуем по телефону. Оплата при получении наличными или картой.</p>
          </div>
          <div id="consult-belarus" hidden>
            <h3>Доставка по Беларуси</h3>
            <p>Отправим заказ маршрутным транспортом после полной предоплаты. Дату, рейс и стоимость согласуем заранее.</p>
          </div>
          <noscript><p>Минск в пределах МКАД — от 15 BYN. Другие города Беларуси — от 20 BYN по полной предоплате.</p></noscript>
          <a href="dostavka.html">Все условия доставки</a>
        </div>
        <div class="consult-bill" hidden>
          <label class="consult-source" hidden>Что доставить?
            <span class="consult-choice"><span aria-hidden="true" id="consult-caption"></span>
            <select id="consult-source">
              <option value="hero">Выбранный товар</option>
              <option value="tool">Товар из расчёта</option>
            </select></span>
          </label>
          <div aria-live="polite" aria-atomic="true">
            <h3 id="consult-product"></h3>
            <div class="consult-row"><span id="consult-quantity"></span><b id="consult-price"></b></div>
            <div class="consult-row"><span>Доставка</span><b id="consult-fee"></b></div>
            <div class="consult-row consult-total"><span>С доставкой</span><strong id="consult-total"></strong></div>
            <p id="consult-weight" hidden>Точную сумму подтвердим после взвешивания.</p>
          </div>
          <p id="consult-cart-note" role="status"></p>
          <button type="button" id="consult-checkout" aria-haspopup="dialog" aria-controls="order-dialog" aria-describedby="consult-cart-note" disabled>Оформить заказ</button>
          <a class="consult-call" href="tel:+375299737895">Позвонить <span>+375 (29) 973-78-95</span></a>
        </div>
      </div>
    </section>'''
